// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// The closing brace is escaped too: Android's regex refuses a bare one, the desktop JVM takes it.
private val HOLE = Regex("""\{(\w+)\}""")

private fun filled(phrase: String, values: JsonObject?): String = HOLE.replace(phrase) { hole ->
    (values?.get(hole.groupValues[1]) as? JsonPrimitive)?.content ?: hole.value
}

// A counted word has a form per count: "products_one", "products_other".
private fun formsOf(key: String, values: JsonObject?): List<String> {
    val count = (values?.get("count") as? JsonPrimitive)?.takeIf { it.isNumber() }?.content?.toDoubleOrNull()

    return when (count) {
        null -> listOf(key)
        1.0 -> listOf("${key}_one", "${key}_other", key)
        else -> listOf("${key}_other", key)
    }
}

// The words the server sent with its answers: the client needs no word file for a page.
public class WordTable internal constructor() {
    private val words = MutableStateFlow<Translations?>(null)

    public val table: StateFlow<Translations?> = words

    // The words of one more answer, also of one the host asked itself. Another language replaces the table.
    public fun take(more: Translations?) {
        if (more == null) return

        val known = words.value?.takeIf { it.language == more.language }?.texts.orEmpty()

        words.value = Translations(more.language, known + more.texts)
    }

    // The text in the user's language, its values filled in. Null: the server sent no word for the key.
    public fun say(text: Text): String? = when (text) {
        is Text.Plain -> text.value
        is Text.Keyed -> {
            val texts = words.value?.texts.orEmpty()

            formsOf(text.key, text.values).firstNotNullOfOrNull(texts::get)?.let { filled(it, text.values) }
        }
    }
}
