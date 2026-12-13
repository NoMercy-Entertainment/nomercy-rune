// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.click
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.rightClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.requestFocus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import tv.nomercy.rune.compose.testing.fakeTimers

private const val TILE = "/abilities/interactions#TestTile:item/1"
private val WRITE = mapOf("DELETE /abilities/items/1" to ok)

// The tile has every trigger. Each test does the gesture and reads which trigger ran.
private fun mountTile(block: ComposeUiTest.(Page) -> Unit) = mountPage(pageOf(Slots.interactions), WRITE) { page ->
    waitForTrigger(page, "visible")
    page.triggers.clear()
    block(page)
}

private fun Page.deletes(): Int = sent("DELETE", "/abilities/items/1").size

class InteractionsTest {
    @Test
    fun `on_ a component with two triggers in its map runs the action of each`() {
        val go = buildJsonObject {
            put("kind", "navigate")
            put("target", "/abilities")
        }
        val answer = withProps(Slots.interactions, TILE, mapOf("on" to buildJsonObject { put("press", go); put("secondary", go) }))

        mountPage(pageOf(answer), WRITE) { page ->
            node(TILE).performMouseInput { click() }
            node(TILE).performMouseInput { rightClick() }
            waitUntil(5_000) { page.triggers.size >= 2 }

            assertEquals(listOf("press", "secondary"), page.triggers)
        }
    }

    @Test
    fun `trigger_press_ a click runs the action`() = mountTile { page ->
        node(TILE).performClick()
        waitForTrigger(page, "press")
    }

    @Test
    fun `trigger_press_ Enter runs the action on a component that is not a button`() = mountTile { page ->
        node(TILE).requestFocus()
        page.triggers.clear()
        node(TILE).performKeyInput { keyDown(Key.Enter); keyUp(Key.Enter) }
        waitUntil(5_000) { page.triggers.isNotEmpty() }

        assertEquals(listOf("press"), page.triggers)
    }

    @Test
    fun `trigger_press_ Space runs the action on a component that is not a button`() = mountTile { page ->
        node(TILE).requestFocus()
        page.triggers.clear()
        node(TILE).performKeyInput { keyDown(Key.Spacebar); keyUp(Key.Spacebar) }
        waitUntil(5_000) { page.triggers.isNotEmpty() }

        assertEquals(listOf("press"), page.triggers)
    }

    @Test
    fun `trigger_press_ the D-pad center key runs the action`() = mountTile { page ->
        node(TILE).requestFocus()
        page.triggers.clear()
        node(TILE).performKeyInput { keyDown(Key.DirectionCenter); keyUp(Key.DirectionCenter) }
        waitUntil(5_000) { page.triggers.isNotEmpty() }

        assertEquals(listOf("press"), page.triggers)
    }

    @Test
    fun `trigger_longPress_ a pointer held for the time runs the action, a short one does not`() {
        val time = fakeTimers()

        mountPage(pageOf(Slots.interactions), WRITE, timers = time) { page ->
            waitForTrigger(page, "visible")
            page.triggers.clear()

            node(TILE).performTouchInput { down(center) }
            node(TILE).performTouchInput { up() }
            time.advance(1000)
            waitForIdle()

            assertFalse("longPress" in page.triggers)

            // The short tap was a click: it ran the press. Only the press of the long gesture is under test.
            waitForTrigger(page, "press")
            page.triggers.clear()

            node(TILE).performTouchInput { down(center) }
            time.advance(499)
            waitForIdle()

            assertFalse("longPress" in page.triggers)

            time.advance(1)
            waitForTrigger(page, "longPress")

            node(TILE).performTouchInput { up() }
            waitForIdle()

            assertFalse("press" in page.triggers, "the press that ends a long press is not a click")
        }
    }

    @Test
    fun `trigger_longPress_ a long press of the D-pad center key runs the action`() {
        val time = fakeTimers()

        mountPage(pageOf(Slots.interactions), WRITE, timers = time) { page ->
            waitForTrigger(page, "visible")
            node(TILE).requestFocus()
            page.triggers.clear()

            node(TILE).performKeyInput { keyDown(Key.DirectionCenter) }
            time.advance(500)
            waitForTrigger(page, "longPress")

            node(TILE).performKeyInput { keyUp(Key.DirectionCenter) }
            waitForIdle()

            assertEquals(listOf("longPress"), page.triggers)
        }
    }

    @Test
    fun `trigger_secondary_ a right click runs the action`() = mountTile { page ->
        node(TILE).performMouseInput { rightClick() }
        waitForTrigger(page, "secondary")
        assertFalse("press" in page.triggers)
    }

    @Test
    fun `trigger_secondary_ the Menu key of a remote runs the action`() = mountTile { page ->
        node(TILE).requestFocus()
        page.triggers.clear()
        node(TILE).performKeyInput { keyDown(Key.Menu); keyUp(Key.Menu) }
        waitForTrigger(page, "secondary")
    }

    @Test
    fun `trigger_focus_ focus arriving runs the action`() = mountTile { page ->
        node(TILE).requestFocus()
        waitForTrigger(page, "focus")
    }

    @Test
    fun `trigger_blur_ focus leaving runs the action`() = mountTile { page ->
        node(TILE).requestFocus()
        waitForTrigger(page, "focus")
        page.triggers.clear()
        page.host.clearFocus()
        waitForTrigger(page, "blur")
    }

    @Test
    fun `trigger_hover_ the pointer resting on it runs the action`() = mountTile { page ->
        node(TILE).performMouseInput { enter(center) }
        waitForTrigger(page, "hover")
    }

    @Test
    fun `trigger_visible_ it runs once when the component scrolls into view`() = mountPage(pageOf(Slots.interactions), WRITE) { page ->
        waitForTrigger(page, "visible")

        // A later trigger proves the layout has reported again; "visible" must not have run twice.
        node("sentinel").performScrollTo()
        waitForTrigger(page, "nearEnd")

        assertEquals(1, page.triggers.count { it == "visible" })
    }

    @Test
    fun `trigger_nearEnd_ it runs when the sentinel at the end of a list scrolls near`() = mountTile { page ->
        waitForIdle()
        assertFalse("nearEnd" in page.triggers)

        node("sentinel").performScrollTo()
        waitForTrigger(page, "nearEnd")
    }

    @Test
    fun `trigger_drag_ dragging the component runs the action`() = mountTile { page ->
        node(TILE).performTouchInput { down(center); moveBy(Offset(0f, 60f)); up() }
        waitForTrigger(page, "drag")
    }

    @Test
    fun `trigger_drop_ dropping on the component runs the action`() {
        val go = buildJsonObject {
            put("kind", "navigate")
            put("target", "/abilities")
        }
        val dropOnSecond =
            withProps(Slots.interactions, "/abilities/interactions#TestGroup/TestTile:item/2", mapOf("on" to buildJsonObject { put("drop", go) }))

        mountPage(pageOf(dropOnSecond), WRITE) { page ->
            waitForTrigger(page, "visible")
            page.triggers.clear()

            // The first tile can be dragged. Dropping it on the second tile runs the drop of the second.
            val target = node("/abilities/interactions#TestGroup/TestTile:item/2").fetchSemanticsNode().boundsInRoot.center
            val from = node(TILE).fetchSemanticsNode().boundsInRoot.center

            node(TILE).performTouchInput { down(center); moveBy(target - from); up() }
            waitForTrigger(page, "drop")
        }
    }

    @Test
    fun `trigger_key_ the named key runs the action`() = mountTile { page ->
        node(TILE).requestFocus()
        node(TILE).performKeyInput { keyDown(Key.Enter); keyUp(Key.Enter) }
        waitForIdle()

        assertEquals(0, page.deletes())

        node(TILE).performKeyInput { keyDown(Key.Delete); keyUp(Key.Delete) }
        waitUntil(5_000) { page.deletes() == 1 }
    }

    @Test
    fun `trigger_swipe_ a travel over the threshold in the direction runs the action`() = mountTile { page ->
        node(TILE).performTouchInput { down(Offset(200f, 10f)); moveTo(Offset(190f, 10f)); up() }
        node(TILE).performTouchInput { down(Offset(200f, 10f)); moveTo(Offset(320f, 10f)); up() }
        waitForIdle()

        assertEquals(0, page.deletes())

        node(TILE).performTouchInput { down(Offset(200f, 10f)); moveTo(Offset(80f, 10f)); up() }
        waitUntil(5_000) { page.deletes() == 1 }
    }
}
