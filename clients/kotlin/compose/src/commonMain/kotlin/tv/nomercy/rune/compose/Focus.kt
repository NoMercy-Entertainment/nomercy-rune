// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.foundation.focusable

// The last component that had focus: a dialog that closes puts focus back on it.
internal class FocusTracker {
    var last: FocusRequester? = null
}

// One focusable component inside a group or a trap.
internal class FocusMember(val requester: FocusRequester, val place: Int) {
    var order: Long = 0
    var entry: Boolean = false
    var focused: Boolean = false
}

// A component with `focus.group` or `focus.trap`: it owns the members below it.
internal class FocusScope(val group: Boolean, val trap: Boolean, val parent: FocusScope? = null) {
    val members = mutableListOf<FocusMember>()
    var current: FocusMember? by mutableStateOf(null)
    var moving: Boolean by mutableStateOf(false)
    var places = 0

    // How many text fields in this scope or below it have focus: the arrow keys then belong to the text.
    var typing = 0

    // By `order`, then by place in the page.
    fun ordered(): List<FocusMember> = members.sortedWith(compareBy<FocusMember>({ it.order }, { it.place }))

    fun start(): FocusMember? = members.firstOrNull { it.entry } ?: ordered().firstOrNull()

    // Roving: one member of a group is in the tab order, the others are reached with the arrow keys.
    fun canFocus(member: FocusMember): Boolean = !group || moving || member.focused || (current?.takeIf { it in members } ?: start()) === member

    fun moveTo(member: FocusMember) {
        moving = true
        current = member

        try {
            runCatching { member.requester.requestFocus() }
        } finally {
            moving = false
        }
    }

    fun typingChanged(delta: Int) {
        var scope: FocusScope? = this

        while (scope != null) {
            scope.typing += delta
            scope = scope.parent
        }
    }
}

// What a component knows of the form and the focus scope around it and of its own.
internal class NodeContext(
    val form: FormScope?,
    val focus: FocusScope?,
    val parentForm: FormScope?,
    val parentFocus: FocusScope?,
)

internal val LocalRuneNode = compositionLocalOf<NodeContext?> { null }
internal val LocalFormScope = compositionLocalOf<FormScope?> { null }
internal val LocalFocusScope = compositionLocalOf<FocusScope?> { null }

// The next index for a key, the same as the Vue layer: arrows step, Home and End jump, and the ends hold.
internal fun nextIndex(key: Key, at: Int, count: Int): Int? {
    if (count == 0) return null

    val step = when (key) {
        Key.DirectionRight, Key.DirectionDown -> 1
        Key.DirectionLeft, Key.DirectionUp -> -1
        Key.MoveHome -> return 0
        Key.MoveEnd -> return count - 1
        else -> return null
    }

    return (at + step).coerceIn(0, count - 1)
}

// The arrow keys, Home and End move inside the group, in order. A text field keeps its arrow keys.
internal fun Modifier.runeGroupKeys(scope: FocusScope): Modifier = onPreviewKeyEvent { event ->
    if (event.type != KeyEventType.KeyDown || scope.typing > 0) return@onPreviewKeyEvent false

    val ordered = scope.ordered()
    val next = nextIndex(event.key, ordered.indexOfFirst { it.focused }, ordered.size) ?: return@onPreviewKeyEvent false

    scope.moveTo(ordered[next])

    true
}

// Tab and Shift+Tab turn around at the ends of the dialog.
internal fun Modifier.runeTrapKeys(scope: FocusScope): Modifier = onPreviewKeyEvent { event ->
    if (event.type != KeyEventType.KeyDown || event.key != Key.Tab) return@onPreviewKeyEvent false

    val stops = scope.members.sortedBy { it.place }
    val first = stops.firstOrNull() ?: return@onPreviewKeyEvent true
    val last = stops.last()
    val active = stops.firstOrNull { it.focused }

    when {
        event.isShiftPressed && (active == null || active === first) -> {
            runCatching { last.requester.requestFocus() }
            true
        }

        !event.isShiftPressed && (active == null || active === last) -> {
            runCatching { first.requester.requestFocus() }
            true
        }

        else -> false
    }
}

// The focus part of a component: the requester, the focus facts, and (when it is focusable) the focus target.
internal fun Modifier.runeFocus(
    requester: FocusRequester,
    scope: FocusScope?,
    member: FocusMember?,
    tracker: FocusTracker,
    focusable: Boolean,
    onFocused: (Boolean) -> Unit,
): Modifier = this
    .focusRequester(requester)
    .onFocusChanged { state ->
        member?.focused = state.isFocused

        if (state.isFocused) {
            tracker.last = requester

            if (member != null) scope?.current = member
        }

        onFocused(state.isFocused)
    }
    .then(
        if (focusable) {
            Modifier
                .focusProperties { canFocus = member == null || scope == null || scope.canFocus(member) }
                .focusable()
        } else {
            Modifier
        },
    )
