// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithContentDescription
import kotlin.test.Test
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

private const val TILE = "/abilities/accessibility#TestTile:item/1"

@OptIn(ExperimentalTestApi::class)
class WordsTest {
    private val page = pageOf(withProps(Slots.accessibility, TILE, jsonObject("""{"a11y":{"label":{"key":"Close"}}}""")))
    private val words = json("""{"language":"nl","texts":{"Close":"Sluiten"}}""")

    private fun withWords(answer: JsonElement): JsonElement = JsonObject(answer as JsonObject + ("words" to words))

    @Test
    fun `a text is the word the server sent, not the app's own`() = mountPage(withWords(page)) {
        onNodeWithContentDescription("Sluiten").assertExists()
    }

    @Test
    fun `a text is the app's own word when the server sent none`() = mountPage(page) {
        onNodeWithContentDescription("t:Close").assertExists()
    }
}
