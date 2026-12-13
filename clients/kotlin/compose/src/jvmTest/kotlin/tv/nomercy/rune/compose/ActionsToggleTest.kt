// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

@file:OptIn(ExperimentalTestApi::class)

package tv.nomercy.rune.compose

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.performClick
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.serialization.json.JsonArray

private const val TILE = "/abilities/actions#TestTile:item/1"
private const val ADDRESS = "/abilities/items/1/like"
private val LIKE = jsonObject("""{"id":"like","title":"Like","isOn":false,"action":{"kind":"request","target":"$ADDRESS","method":"POST","body":{"value":true}},"undo":{"kind":"request","target":"$ADDRESS","method":"POST","body":{"value":false}}}""")

private fun ComposeUiTest.state(tag: String): ToggleableState? =
    node(tag).fetchSemanticsNode().config.getOrNull(SemanticsProperties.ToggleableState)

private fun mountLike(routes: Map<String, Route>, block: ComposeUiTest.(Page) -> Unit) =
    mountPage(pageOf(withProps(Slots.actions, TILE, mapOf("actions" to JsonArray(listOf(LIKE))))), routes, block = block)

class ActionsToggleTest {
    @Test
    fun `actions_isOn_ a toggle says whether it is on, and a plain button says nothing`() {
        mountPage(pageOf(Slots.actions)) { assertEquals(null, state("action:delete")) }
        mountLike(emptyMap()) { assertEquals(ToggleableState.Off, state("action:like")) }
    }

    @Test
    fun `actions_undo_ a press runs the action, the next press its undo, and the toggle flips after each ok`() = mountLike(mapOf("POST $ADDRESS" to ok)) { page ->
        node("action:like").performClick()
        waitUntil(5_000) { state("action:like") == ToggleableState.On }

        node("action:like").performClick()
        waitUntil(5_000) { state("action:like") == ToggleableState.Off }

        assertEquals(listOf("""{"value":true}""", """{"value":false}"""), page.sent("POST", ADDRESS).map { it.body.toString() })
    }

    @Test
    fun `actions_isOn_ a write that fails leaves the toggle as it was`() = mountLike(emptyMap()) { page ->
        node("action:like").performClick()
        waitUntil(5_000) { page.sent("POST", ADDRESS).size == 1 }
        waitForIdle()

        assertEquals(ToggleableState.Off, state("action:like"))
    }
}
