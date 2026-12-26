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
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

public sealed interface LoadState {
    public data object Ready : LoadState

    // `message` is the title of the problem, or what the transport said. `detail` and `traceId` are the problem's:
    // a view can show them to the user and to support. `httpStatus` is null when the server gave no answer.
    public data class Failed(
        val message: String,
        val retry: () -> Unit,
        val detail: String? = null,
        val traceId: String? = null,
        val httpStatus: Int? = null,
    ) : LoadState
}

private fun failedState(message: String, retry: () -> Unit, problem: ProblemDetails?) =
    LoadState.Failed(message, retry, problem?.detail, problem?.traceId, problem?.status)

public data class PageSnapshot(
    // Of the page itself: a failed page keeps the old content in `page`.
    val page: ReadPage?,
    val state: LoadState,
    // The state of each slot, by link.
    val slots: Map<String, LoadState>,
    val problems: List<ReadProblem>,
)

private val NO_PAGE = PageSnapshot(page = null, state = LoadState.Ready, slots = emptyMap(), problems = emptyList())

private fun slotProblems(link: String, problems: List<ReadProblem>): List<ReadProblem> =
    problems.map { it.copy(path = "$link:${it.path}") }

private fun problemsOutside(link: String, problems: List<ReadProblem>): List<ReadProblem> =
    problems.filter { !it.path.startsWith("$link:") }

// The page with this one slot changed and ready. Null when the page has no slot with this link.
private fun PageSnapshot.withSlot(link: String, change: (ReadSlot) -> ReadSlot): PageSnapshot? {
    if (page == null || page.slots.none { it.link == link }) return null

    return copy(
        page = page.copy(slots = page.slots.map { if (it.link == link) change(it) else it }),
        slots = slots + (link to LoadState.Ready),
    )
}

private fun JsonObject.hasId(componentId: String): Boolean = this["id"].asString() == componentId

// The page a client shows. One thread or one dispatcher owns it: it holds no lock.
public class PageStore internal constructor(private val contract: Contract) {
    private val state = MutableStateFlow(NO_PAGE)

    public val snapshot: StateFlow<PageSnapshot> = state

    // The words the pages and writes brought. They outlive a page: a message can show after it.
    public val words: WordTable = WordTable()

    // False when there is no next snapshot: nothing changed.
    private fun publish(next: PageSnapshot?): Boolean {
        if (next == null) return false

        state.value = next

        return true
    }

    public fun slotLinkOf(componentId: String): String? = state.value.page?.slots
        ?.firstOrNull { slot -> propsIn(slot) { it.hasId(componentId) }.isNotEmpty() }?.link

    public fun setPage(json: JsonElement) {
        val read = readPage(json, contract)

        // First the words: no view draws the page without them.
        words.take(read.value.words)
        publish(
            PageSnapshot(
                page = read.value,
                state = LoadState.Ready,
                slots = read.value.slots.associate { it.link to LoadState.Ready },
                problems = read.problems,
            ),
        )
    }

    // False when the page has no slot with this link. A list keeps the next parts it had loaded.
    public fun replaceSlot(json: JsonElement): Boolean {
        val read = readSlot(json, contract)
        val link = read.value.link
        val next = state.value.withSlot(link) { withLoadedParts(it, read.value) }

        return publish(next?.copy(problems = problemsOutside(link, next.problems) + slotProblems(link, read.problems)))
    }

    // The slot has nothing to show: it stays on the page, empty, for its next update. False when the page has no slot with this link.
    public fun emptySlot(link: String): Boolean {
        val next = state.value.withSlot(link) { it.copy(components = emptyList()) }

        return publish(next?.copy(problems = problemsOutside(link, next.problems)))
    }

    // The components of one address, as the answer has them. Without an answer they go. False when the page has no such slot.
    public fun replaceComponents(address: ComponentAddress, json: JsonElement? = null): Boolean {
        val read = json?.let { readSlot(it, contract) }
        val fresh = read?.value?.components.orEmpty().associate { it.props["id"] to it.props }

        val next = state.value.withSlot(address.link) { slot ->
            rewriteSlot(slot) { props ->
                val incoming = fresh[props["id"]]

                when {
                    props["target"].asString() != address.target -> Decision.Inside
                    incoming == null -> Decision.Remove
                    else -> Decision.Replace(keepLoadedParts(props, incoming))
                }
            }
        }

        return publish(next?.copy(problems = next.problems + slotProblems(address.link, read?.problems.orEmpty())))
    }

    // Adds the items of the next part of a list. False when nothing was there to add to.
    public fun appendNext(componentId: String, json: JsonElement): Boolean {
        val read = readSlot(json, contract)
        val incoming = read.value.components.firstOrNull { it.props.hasId(componentId) }
        val link = slotLinkOf(componentId)

        if (incoming == null || link == null) return false

        val next = state.value.withSlot(link) { slot ->
            rewriteSlot(slot) { props ->
                if (props.hasId(componentId)) Decision.Replace(appendProps(props, incoming.props)) else Decision.Inside
            }
        }

        return publish(next?.copy(problems = next.problems + slotProblems(link, read.problems)))
    }

    public fun applyChange(change: Change): ChangeResult {
        val current = state.value
        val page = current.page ?: return ChangeResult()
        val changed = withChange(page, change)

        if (changed.slots.indices.any { changed.slots[it] !== page.slots[it] }) {
            publish(current.copy(page = page.copy(slots = changed.slots)))
        }

        return changed.toReload
    }

    // Another page is asked for and there is no answer to show: the page before goes.
    internal fun dropPage() {
        publish(NO_PAGE)
    }

    public fun markPageFailed(message: String, retry: () -> Unit, problem: ProblemDetails? = null) {
        publish(state.value.copy(state = failedState(message, retry, problem)))
    }

    public fun markSlotFailed(link: String, message: String, retry: () -> Unit, problem: ProblemDetails? = null) {
        val current = state.value

        publish(current.copy(slots = current.slots + (link to failedState(message, retry, problem))))
    }

    public fun addProblem(problem: ReadProblem) {
        val current = state.value

        publish(current.copy(problems = current.problems + problem))
    }
}

public fun createPageStore(contract: Contract): PageStore = PageStore(contract)
