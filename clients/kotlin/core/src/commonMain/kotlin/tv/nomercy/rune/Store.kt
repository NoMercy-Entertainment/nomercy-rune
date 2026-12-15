// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

public sealed interface LoadState {
    public data object Ready : LoadState

    // `message` is the title of the problem, or what the transport said. `detail` and `traceId` are the problem's:
    // a view can show them to the user and to support.
    public data class Failed(
        val message: String,
        val retry: () -> Unit,
        val detail: String? = null,
        val traceId: String? = null,
    ) : LoadState
}

public data class PageSnapshot(
    // Of the page itself: a failed page keeps the old content in `page`.
    val page: ReadPage?,
    val state: LoadState,
    // The state of each slot, by link.
    val slots: Map<String, LoadState>,
    val problems: List<ReadProblem>,
)

public data class ChangeResult(
    // The links of the slots the caller has to load again, in page order.
    val slotsToReload: List<String>,
)

private fun hasChangedRule(slot: ReadSlot, data: String): Boolean =
    slot.update?.any { it.`when` == "changed" && it.data == data } ?: false

private fun slotProblems(link: String, problems: List<ReadProblem>): List<ReadProblem> =
    problems.map { it.copy(path = "$link:${it.path}") }

private fun isComponentList(value: JsonElement?): Boolean =
    value is JsonArray && value.isNotEmpty() && value.all { it is JsonObject && it["component"].asString() != null }

private fun JsonObject.hasId(componentId: String): Boolean = this["id"].asString() == componentId

// The target's props with the next part added to each list of components. `next` is the new part's own.
private fun appendProps(target: JsonObject, incoming: JsonObject): JsonObject {
    val entries = LinkedHashMap<String, JsonElement>()

    for ((name, value) in target) {
        if (name == "next") continue

        val more = incoming[name]

        entries[name] = if (isComponentList(value) && isComponentList(more)) {
            JsonArray((value as JsonArray) + (more as JsonArray))
        } else {
            value
        }
    }

    incoming["next"].asString()?.let { entries["next"] = JsonPrimitive(it) }

    return JsonObject(entries)
}

// The page a client shows. One thread or one dispatcher owns it: it holds no lock.
public class PageStore internal constructor(private val contract: Contract) {
    private val state = MutableStateFlow(
        PageSnapshot(page = null, state = LoadState.Ready, slots = emptyMap(), problems = emptyList()),
    )

    public val snapshot: StateFlow<PageSnapshot> = state

    private fun publish(next: PageSnapshot) {
        state.value = next
    }

    public fun slotLinkOf(componentId: String): String? =
        state.value.page?.slots?.firstOrNull { slot -> slotHolds(slot) { it.hasId(componentId) } }?.link

    public fun setPage(json: JsonElement) {
        val read = readPage(json, contract)

        publish(
            PageSnapshot(
                page = read.value,
                state = LoadState.Ready,
                slots = read.value.slots.associate { it.link to LoadState.Ready },
                problems = read.problems,
            ),
        )
    }

    // False when the page has no slot with this link.
    public fun replaceSlot(json: JsonElement): Boolean {
        val current = state.value
        val page = current.page
        val read = readSlot(json, contract)
        val link = read.value.link

        if (page == null || page.slots.none { it.link == link }) return false

        val kept = current.problems.filter { !it.path.startsWith("$link:") }

        publish(
            current.copy(
                page = page.copy(slots = page.slots.map { if (it.link == link) read.value else it }),
                slots = current.slots + (link to LoadState.Ready),
                problems = kept + slotProblems(link, read.problems),
            ),
        )

        return true
    }

    // The slot has nothing to show: it stays on the page, empty, for its next update. False when the page has no slot with this link.
    public fun emptySlot(link: String): Boolean {
        val current = state.value
        val page = current.page

        if (page == null || page.slots.none { it.link == link }) return false

        publish(
            current.copy(
                page = page.copy(slots = page.slots.map { if (it.link == link) it.copy(components = emptyList()) else it }),
                slots = current.slots + (link to LoadState.Ready),
                problems = current.problems.filter { !it.path.startsWith("$link:") },
            ),
        )

        return true
    }

    // Adds the items of the next part of a list. False when nothing was there to add to.
    public fun appendNext(componentId: String, json: JsonElement): Boolean {
        val current = state.value
        val page = current.page
        val read = readSlot(json, contract)
        val incoming = read.value.components.firstOrNull { it.props.hasId(componentId) }
        val link = slotLinkOf(componentId)

        if (page == null || incoming == null || link == null) return false

        val slots = page.slots.map { slot ->
            if (slot.link != link) {
                slot
            } else {
                rewriteSlot(slot) { props ->
                    if (props.hasId(componentId)) Decision.Replace(appendProps(props, incoming.props)) else Decision.Inside
                }
            }
        }

        publish(
            current.copy(
                page = page.copy(slots = slots),
                slots = current.slots + (link to LoadState.Ready),
                problems = current.problems + slotProblems(link, read.problems),
            ),
        )

        return true
    }

    public fun applyChange(change: Change): ChangeResult {
        val current = state.value
        val page = current.page ?: return ChangeResult(emptyList())
        val reload = mutableSetOf<String>()
        var slots = page.slots

        // removed: one thing is gone. With a data name, only slots that listen to it.
        for (removed in change.removed.orEmpty()) {
            slots = slots.map { slot ->
                if (removed.data != null && !hasChangedRule(slot, removed.data)) return@map slot

                val next = rewriteSlot(slot) { props ->
                    if (props["shows"].asString() == removed.shows) Decision.Remove else Decision.Inside
                }

                // The slot lost its last component: it loads again, one time.
                if (next !== slot && next.components.isEmpty()) reload.add(slot.link)

                next
            }
        }

        // updated: every slot that shows the thing loads again.
        for (shows in change.updated.orEmpty()) {
            for (slot in slots) {
                if (slotHolds(slot) { it["shows"].asString() == shows }) reload.add(slot.link)
            }
        }

        // changed: every slot with that "changed" rule loads again.
        for (data in change.changed.orEmpty()) {
            for (slot in slots) {
                if (hasChangedRule(slot, data)) reload.add(slot.link)
            }
        }

        if (slots.indices.any { slots[it] !== page.slots[it] }) {
            publish(current.copy(page = page.copy(slots = slots)))
        }

        return ChangeResult(slots.map { it.link }.filter { it in reload })
    }

    public fun markPageFailed(message: String, retry: () -> Unit, problem: ProblemDetails? = null) {
        publish(state.value.copy(state = LoadState.Failed(message, retry, problem?.detail, problem?.traceId)))
    }

    public fun markSlotFailed(link: String, message: String, retry: () -> Unit, problem: ProblemDetails? = null) {
        val current = state.value

        publish(
            current.copy(slots = current.slots + (link to LoadState.Failed(message, retry, problem?.detail, problem?.traceId))),
        )
    }

    public fun addProblem(problem: ReadProblem) {
        val current = state.value

        publish(current.copy(problems = current.problems + problem))
    }
}

public fun createPageStore(contract: Contract): PageStore = PageStore(contract)
