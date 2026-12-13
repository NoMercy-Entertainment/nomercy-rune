// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.requestFocus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.serialization.json.JsonElement

private const val GROUP = "/abilities/focus#TestGroup/TestTile:item/"
private const val FIRST = "${GROUP}1"
private const val SECOND = "${GROUP}2"
private const val THIRD = "${GROUP}3"
private const val DIALOG = "/abilities/focus#TestGroup~2"
private const val INSIDE = "/abilities/focus#TestGroup~2/TestTile:item/4"

private fun withoutDialog(): JsonElement = firstComponents(Slots.focus, 1)

private fun mountGroup(slot: JsonElement = withoutDialog(), block: ComposeUiTest.(Page) -> Unit) = mountPage(pageOf(slot), block = block)

private fun ComposeUiTest.press(key: Key) = node(FIRST).let { _ ->
    onRoot().performKeyInput { keyDown(key); keyUp(key) }
    waitForIdle()
}

private fun ComposeUiTest.onRoot() = onNodeWithTag(FIRST, useUnmergedTree = true)

class FocusTest {
    @Test
    fun `focus_focusable_ focus can land on a component that says so`() = mountPage(pageOf(Slots.focus)) {
        node(INSIDE).requestFocus()
        node(INSIDE).assertIsFocused()
    }

    @Test
    fun `focus_group_ the arrow keys move inside the group, in order, and stay inside`() = mountGroup {
        node(FIRST).requestFocus()

        // The second tile has order 2: it comes after the third.
        press(Key.DirectionRight)
        node(THIRD).assertIsFocused()

        press(Key.DirectionDown)
        node(SECOND).assertIsFocused()

        press(Key.DirectionRight)
        node(SECOND).assertIsFocused()

        press(Key.DirectionLeft)
        node(THIRD).assertIsFocused()
    }

    @Test
    fun `focus_group_ the arrow keys in a focused text field stay in the field`() {
        val root = "/abilities/fields#TestGroup"
        val focusable = mapOf("focus" to jsonObject("""{"focusable":true}"""))
        val answer = withProps(
            withProps(withProps(Slots.fields, root, mapOf("focus" to jsonObject("""{"group":true}"""))), "$root/TestInput", focusable),
            "$root/TestInput~2",
            focusable,
        )

        mountPage(pageOf(answer)) {
            node("$root/TestInput").requestFocus()
            node("$root/TestInput").performKeyInput { keyDown(Key.DirectionDown); keyUp(Key.DirectionDown) }
            waitForIdle()
            node("$root/TestInput").assertIsFocused()
        }
    }

    @Test
    fun `focus_entry_ the group gives focus to its entry first`() = mountGroup {
        node(FIRST).requestFocus()
        node(FIRST).assertIsFocused()
        assertEquals(true, node(FIRST).fetchSemanticsNode().config.getOrNull(RuneSemantics.Entry))
    }

    @Test
    fun `focus_trap_ Tab and Shift+Tab stay inside the dialog`() = mountPage(pageOf(Slots.focus)) {
        node(INSIDE).requestFocus()

        onRoot().performKeyInput { keyDown(Key.Tab); keyUp(Key.Tab) }
        waitForIdle()
        node(INSIDE).assertIsFocused()

        onRoot().performKeyInput { keyDown(Key.ShiftLeft); keyDown(Key.Tab); keyUp(Key.Tab); keyUp(Key.ShiftLeft) }
        waitForIdle()
        node(INSIDE).assertIsFocused()
    }

    @Test
    fun `focus_restore_ closing the dialog puts focus back on the component that had it`() = mountGroup { page ->
        node(FIRST).requestFocus()
        node(FIRST).assertIsFocused()

        page.client.store.replaceSlot(Slots.focus)
        waitUntil(5_000) { node(DIALOG).isPresent() }

        page.client.store.replaceSlot(withoutDialog())
        waitUntil(5_000) { !node(DIALOG).isPresent() }
        waitForIdle()
        node(FIRST).assertIsFocused()
    }

    @Test
    fun `focus_order_ the order of a component sorts it among its group`() = mountGroup {
        node(FIRST).requestFocus()
        press(Key.MoveEnd)

        node(SECOND).assertIsFocused()
        assertEquals(2L, node(SECOND).fetchSemanticsNode().config.getOrNull(RuneSemantics.Order))
    }
}

private fun androidx.compose.ui.test.SemanticsNodeInteraction.isPresent(): Boolean = runCatching { fetchSemanticsNode() }.isSuccess

private fun <T> androidx.compose.ui.semantics.SemanticsConfiguration.getOrNull(key: androidx.compose.ui.semantics.SemanticsPropertyKey<T>): T? =
    if (contains(key)) get(key) else null
