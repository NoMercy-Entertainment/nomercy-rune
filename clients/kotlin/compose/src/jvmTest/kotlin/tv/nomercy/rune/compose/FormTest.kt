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
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.requestFocus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private const val GROUP = "/abilities/fields#TestGroup"
private val SEND = jsonObject("""{"kind":"request","method":"POST","target":"/music/playlists"}""")
private val OK = mapOf("POST /music/playlists" to ok)

private fun mountForm(routes: Map<String, Route> = OK, block: ComposeUiTest.(Page) -> Unit) {
    val answer = withProps(Slots.fields, GROUP, mapOf("on" to JsonObject(mapOf("submit" to SEND))))

    mountPage(pageOf(answer), routes, block = block)
}

private fun ComposeUiTest.enter(id: String) {
    node(id).requestFocus()
    node(id).performKeyInput { keyDown(Key.Enter); keyUp(Key.Enter) }
}

private const val NAME = "$GROUP/TestInput"
private const val COUNT = "$GROUP/TestInput~2"

class FormTest {
    @Test
    fun `form_ a valid submit sends the values of the fields, by name, as the body`() = mountForm { page ->
        node(NAME).performTextReplacement("Road trip")
        enter(NAME)
        waitUntil(5_000) { page.sent("POST", "/music/playlists").size == 1 }

        val body = page.sent("POST", "/music/playlists")[0].body as JsonObject

        assertEquals(JsonPrimitive("Road trip"), body["name"])
        assertEquals(JsonPrimitive(3.0), body["count"])
        assertEquals(JsonPrimitive(true), body["enabled"])
        assertTrue("secret" !in body && "upload" !in body)
    }

    @Test
    fun `form_ a field that is not valid sends nothing, marks every wrong field, and focuses the first`() = mountForm { page ->
        node(COUNT).performTextReplacement("99")
        node(NAME).performTextReplacement("")
        enter(COUNT)
        waitForIdle()

        assertEquals(0, page.sent("POST", "/music/playlists").size)
        assertEquals(true, node(NAME).fetchSemanticsNode().config.getOrNull(RuneSemantics.Field)?.invalid)
        assertEquals(true, node(COUNT).fetchSemanticsNode().config.getOrNull(RuneSemantics.Field)?.invalid)
        node(NAME).assertIsFocused()
    }

    @Test
    fun `form_ while the request runs a second submit is ignored and the form is busy`() {
        val gate = CompletableDeferred<Unit>()

        mountForm(mapOf("POST /music/playlists" to Route(200, ok.json, gate))) { page ->
            enter(NAME)
            waitUntil(5_000) { node("busy:$GROUP").fetchSemanticsNode().config.getOrNull(SemanticsProperties.Text)?.joinToString("") { it.text } == "busy" }

            enter(NAME)
            waitForIdle()
            assertEquals(1, page.sent("POST", "/music/playlists").size)

            gate.complete(Unit)
            waitUntil(5_000) { node("busy:$GROUP").fetchSemanticsNode().config.getOrNull(SemanticsProperties.Text)?.joinToString("") { it.text } == "idle" }
        }
    }
}
