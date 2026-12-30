// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private const val NEW_IN_CATEGORY = "New in {category}"
private const val PRODUCTS_KEY = "products"

class WordsTest {
    private val dutch = Translations(
        "nl",
        mapOf(
            NEW_IN_CATEGORY to "Nieuw in {category}",
            "${PRODUCTS_KEY}_one" to "{count} product",
            "${PRODUCTS_KEY}_other" to "{count} producten",
        ),
    )

    private fun tableOf(vararg answers: Translations) = WordTable().apply { answers.forEach(::take) }

    private fun counted(count: Int) = Text.Keyed(PRODUCTS_KEY, JsonObject(mapOf("count" to JsonPrimitive(count))))

    @Test
    fun aWordFillsItsValues() {
        val latest = Text.Keyed(NEW_IN_CATEGORY, JsonObject(mapOf("category" to JsonPrimitive("Tuin"))))

        assertEquals("Nieuw in Tuin", tableOf(dutch).say(latest))
    }

    @Test
    fun aCountedWordTakesTheFormOfItsCount() {
        val words = tableOf(dutch)

        assertEquals("1 product", words.say(counted(1)))
        assertEquals("3 producten", words.say(counted(3)))
    }

    @Test
    fun aKeyTheServerDidNotSendSaysNothing() {
        assertNull(tableOf(dutch).say(Text.Keyed("Unknown")))
        assertEquals("Garden lamp", tableOf(dutch).say(Text.Plain("Garden lamp")))
    }

    @Test
    fun wordsOfOneLanguageAddUpAndAnotherLanguageReplacesThem() {
        val close = Translations("nl", mapOf("Close" to "Sluiten"))
        val english = Translations("en", emptyMap())

        assertEquals("1 product", tableOf(dutch, close).say(counted(1)))
        assertNull(tableOf(dutch, close, english).say(Text.Keyed("Close")))
    }

    @Test
    fun aPageBringsItsWords() {
        val store = PageStore(referenceContract())

        store.setPage(parseRune("""{"key":["test"],"slots":[],"words":{"language":"nl","texts":{"Close":"Sluiten"}}}"""))

        assertEquals("Sluiten", store.words.say(Text.Keyed("Close")))
        assertEquals(emptyList(), store.snapshot.value.problems)
    }
}
