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
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import java.util.Collections
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement

private const val TILE = "/abilities/actions#TestTile:item/1"
private val OPEN = """{"id":"open","title":"More info","action":{"kind":"navigate","target":"/abilities"}}"""
private val COPY = """{"id":"copy","title":"Share","action":{"kind":"share","target":"https://example.com/movie/1"}}"""
private val MORE = """{"id":"more","title":"More","action":{"kind":"menu","target":"","items":[$OPEN,$COPY]}}"""
private val SHARE = """{"id":"share","title":"Share","action":{"kind":"share","target":"https://example.com/movie/1"}}"""

private fun answerWith(vararg actions: String): JsonElement =
    pageOf(withProps(Slots.actions, TILE, mapOf("actions" to JsonArray(actions.map { jsonObject(it) }))))

private fun ComposeUiTest.exists(tag: String): Boolean = runCatching { node(tag).assertExists() }.isSuccess

class ClientActionsTest {
    @Test
    fun `menu_ the action opens its items and puts D-pad focus on the first one`() = mountPage(answerWith(MORE)) {
        node("actionmenu").assertDoesNotExist()

        node("action:more").performClick()
        waitUntil(5_000) { exists("actionmenu") }

        node("actionmenu:open").assertIsFocused()
    }

    @Test
    fun `menu_ the arrow keys move focus between the items and Escape closes it`() = mountPage(answerWith(MORE)) {
        node("action:more").performClick()
        waitUntil(5_000) { exists("actionmenu:open") }
        waitForIdle()

        node("actionmenu:open").performKeyInput { keyDown(Key.DirectionDown); keyUp(Key.DirectionDown) }
        node("actionmenu:copy").assertIsFocused()

        node("actionmenu:copy").performKeyInput { keyDown(Key.DirectionUp); keyUp(Key.DirectionUp) }
        node("actionmenu:open").assertIsFocused()

        node("actionmenu:open").performKeyInput { keyDown(Key.Escape); keyUp(Key.Escape) }
        waitForIdle()

        node("actionmenu").assertDoesNotExist()
    }

    @Test
    fun `menu_ an item runs its own action and closes the menu`() = mountPage(answerWith(MORE)) { page ->
        node("action:more").performClick()
        waitUntil(5_000) { exists("actionmenu:open") }

        node("actionmenu:open").performClick()
        waitUntil(5_000) { page.triggers.isNotEmpty() }

        assertEquals(listOf("press"), page.triggers)
        node("actionmenu").assertDoesNotExist()
    }

    @Test
    fun `share_ the action hands its url to the sharer of the host`() {
        val shared = Collections.synchronizedList(mutableListOf<String>())

        mountPage(answerWith(SHARE), share = RuneShare { shared.add(it) }) {
            node("action:share").performClick()
            waitUntil(5_000) { shared.isNotEmpty() }
        }

        assertEquals(listOf("https://example.com/movie/1"), shared)
    }

    @Test
    fun `share_ a handler the host registered is not replaced`() {
        val seen = Collections.synchronizedList(mutableListOf<String>())
        val shared = Collections.synchronizedList(mutableListOf<String>())

        mountPage(
            answerWith(SHARE),
            prepare = { client -> client.onAction("share") { action, _ -> seen.add(action.target) } },
            share = RuneShare { shared.add(it) },
        ) {
            node("action:share").performClick()
            waitUntil(5_000) { seen.isNotEmpty() }
        }

        assertEquals(listOf("https://example.com/movie/1"), seen)
        assertTrue(shared.isEmpty())
    }
}
