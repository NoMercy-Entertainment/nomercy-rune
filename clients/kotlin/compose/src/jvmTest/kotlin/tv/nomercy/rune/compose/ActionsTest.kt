// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.requestFocus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonArray
import tv.nomercy.rune.compose.testing.fakeTimers

private const val TILE = "/abilities/actions#TestTile:item/1"
private val WRITE = mapOf("DELETE /abilities/items/1" to ok)
private val OPEN = jsonObject("""{"id":"open","title":"More info","action":{"kind":"navigate","target":"/abilities"}}""")
private val DELETE = jsonObject("""{"id":"delete","title":"Remove","isDestructive":true,"key":"delete","action":{"kind":"request","target":"/abilities/items/1","method":"DELETE"}}""")

private fun Page.deletes(): Int = sent("DELETE", "/abilities/items/1").size

private fun mountActions(change: Map<String, kotlinx.serialization.json.JsonElement>, block: ComposeUiTest.(Page) -> Unit) =
    mountPage(pageOf(withProps(Slots.actions, TILE, change)), WRITE, fakeTimers(), block = block)

class ActionsTest {
    @Test
    fun `actions_ a click runs the button once`() = mountPage(pageOf(Slots.actions), WRITE) { page ->
        node("action:delete").performClick()
        waitUntil(5_000) { page.deletes() == 1 }
        assertEquals(1, page.deletes())
    }

    @Test
    fun `actions_isDisabled_ a disabled button says so and does not run`() = mountPage(pageOf(Slots.actions), WRITE) { page ->
        assertTrue(node("action:open").fetchSemanticsNode().config.contains(SemanticsProperties.Disabled))

        node("action:open").performClick()
        waitForIdle()

        assertEquals(emptyList(), page.triggers)
    }

    @Test
    fun `actions_key_ the key runs the button, and the button names the key`() = mountPage(pageOf(Slots.actions), WRITE) { page ->
        assertEquals("delete", node("action:delete").fetchSemanticsNode().config[RuneSemantics.KeyShortcut])

        node("action:delete").requestFocus()
        node("action:delete").performKeyInput { keyDown(Key.Delete); keyUp(Key.Delete) }
        waitUntil(5_000) { page.deletes() == 1 }
    }

    @Test
    fun `menu_ the opener says it opens a menu and whether it is open`() = mountActions(mapOf("actions" to JsonArray(emptyList()), "menu" to JsonArray(listOf(OPEN, DELETE)))) {
        assertEquals(false, node("menu").fetchSemanticsNode().config[RuneSemantics.Expanded])

        node("menu").performClick()
        waitForIdle()

        assertEquals(true, node("menu").fetchSemanticsNode().config[RuneSemantics.Expanded])
        node("item:open").assertExists()
        node("item:delete").assertExists()
    }

    @Test
    fun `menu_ the arrow keys move between the items, and Escape closes it and puts focus back`() =
        mountActions(mapOf("actions" to JsonArray(emptyList()), "menu" to JsonArray(listOf(OPEN, DELETE)))) {
            node("menu").performClick()
            waitForIdle()
            node("item:open").requestFocus()

            node("item:open").performKeyInput { keyDown(Key.DirectionDown); keyUp(Key.DirectionDown) }
            node("item:delete").assertIsFocused()

            node("item:delete").performKeyInput { keyDown(Key.DirectionUp); keyUp(Key.DirectionUp) }
            node("item:open").assertIsFocused()

            node("item:open").performKeyInput { keyDown(Key.Escape); keyUp(Key.Escape) }
            waitForIdle()

            node("item:open").assertDoesNotExist()
            node("menu").assertIsFocused()
        }

    @Test
    fun `menu_ an item runs its action and closes the menu`() = mountActions(mapOf("actions" to JsonArray(emptyList()), "menu" to JsonArray(listOf(OPEN, DELETE)))) { page ->
        node("menu").performClick()
        waitForIdle()
        node("item:delete").performClick()
        waitUntil(5_000) { page.deletes() == 1 }

        node("item:delete").assertDoesNotExist()
    }
}
