// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

// A change of more things than this in one slot asks the slot one time, and not every component.
private const val COMPONENT_LOADS_PER_SLOT = 4

// One component that is asked alone: the slot it is in, and its own address.
public data class ComponentAddress(val link: String, val target: String)

// What the caller has to load again, in page order. A slot in the first list has nothing in the second.
public data class ChangeResult(
    val slotsToReload: List<String> = emptyList(),
    val componentsToReload: List<ComponentAddress> = emptyList(),
)

internal class ChangedPage(val slots: List<ReadSlot>, val toReload: ChangeResult)

private fun hasChangedRule(slot: ReadSlot, data: String): Boolean =
    slot.update?.any { it.`when` == "changed" && it.data == data } ?: false

// removed: one thing is gone. With a data name, only slots that listen to it.
private fun withoutRemoved(slot: ReadSlot, removals: List<Removed>): ReadSlot = removals.fold(slot) { left, removed ->
    if (removed.data != null && !hasChangedRule(left, removed.data)) {
        left
    } else {
        rewriteSlot(left) { props ->
            if (props["shows"].asString() == removed.shows) Decision.Remove else Decision.Inside
        }
    }
}

// What to load again of one slot: all of it, or only the components that show an updated thing.
private fun loadsOf(before: ReadSlot, after: ReadSlot, change: Change): ChangeResult {
    val updated = change.updated.orEmpty()
    val holders = propsIn(after) { it["shows"].asString() in updated }
    val targets = holders.mapNotNull { it["target"].asString() }.distinct()
    val lostItsLast = after !== before && after.components.isEmpty()
    val cannotAskEach = holders.any { it["target"].asString() == null } || targets.size > COMPONENT_LOADS_PER_SLOT
    val listens = change.changed.orEmpty().any { hasChangedRule(after, it) }

    return if (lostItsLast || cannotAskEach || listens) {
        ChangeResult(slotsToReload = listOf(after.link))
    } else {
        ChangeResult(componentsToReload = targets.map { ComponentAddress(after.link, it) })
    }
}

/** The slots of a page after a change, and what the caller has to load again. */
internal fun withChange(page: ReadPage, change: Change): ChangedPage {
    val slots = page.slots.map { withoutRemoved(it, change.removed.orEmpty()) }
    val loads = page.slots.zip(slots) { before, after -> loadsOf(before, after, change) }

    return ChangedPage(
        slots,
        ChangeResult(loads.flatMap { it.slotsToReload }, loads.flatMap { it.componentsToReload }),
    )
}
