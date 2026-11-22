// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// A JSON primitive keeps the text it was written with, so 7 and 7.0 stay apart here.
// This is the one place the web runtime needs a Fraction class for.
public fun parseRune(text: String): JsonElement = Json.parseToJsonElement(text)

private fun JsonElement?.literal(): JsonPrimitive? =
    (this as? JsonPrimitive)?.takeIf { it !is JsonNull && !it.isString }

internal fun JsonElement?.isBoolean(): Boolean = literal()?.content.let { it == "true" || it == "false" }

internal fun JsonElement?.isNumber(): Boolean = literal() != null && !isBoolean()

// A number written with a point or an exponent is not an integer.
internal fun JsonElement?.isInteger(): Boolean =
    isNumber() && (this as JsonPrimitive).content.none { it == '.' || it == 'e' || it == 'E' }

public fun JsonElement?.asString(): String? = (this as? JsonPrimitive)?.takeIf { it.isString }?.content

public fun JsonElement?.asBoolean(): Boolean? = if (isBoolean()) (this as JsonPrimitive).content == "true" else null

public fun JsonElement?.asLong(): Long? = if (isInteger()) (this as JsonPrimitive).content.toLongOrNull() else null

public fun JsonElement?.asDouble(): Double? = if (isNumber()) (this as JsonPrimitive).content.toDoubleOrNull() else null

public fun JsonElement?.asObject(): JsonObject? = this as? JsonObject

// The items that decode; the others are left out, as the reader leaves out an item that has its problem already.
public fun <T : Any> JsonElement?.asList(item: (JsonElement?) -> T?): List<T>? =
    (this as? JsonArray)?.mapNotNull(item)

public fun <T : Any> JsonElement?.asMap(item: (JsonElement?) -> T?): Map<String, T>? =
    (this as? JsonObject)?.let { map ->
        val kept = LinkedHashMap<String, T>()

        for ((name, value) in map) {
            item(value)?.let { kept[name] = it }
        }

        kept
    }
