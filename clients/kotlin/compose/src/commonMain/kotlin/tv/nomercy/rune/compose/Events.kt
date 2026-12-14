// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import tv.nomercy.rune.ActionContext

// The triggers the layer binds itself (gestures, keys, focus). Any other name in `on` is an event of the component.
private val FIXED_TRIGGERS = setOf(
    "press", "longPress", "secondary", "focus", "blur", "hover", "change", "submit", "visible", "nearEnd", "drag", "drop",
)

private val FIXED_PREFIXES = listOf("key:", "swipe:")

internal fun isFixedTrigger(name: String): Boolean = name in FIXED_TRIGGERS || FIXED_PREFIXES.any { name.startsWith(it) }

// The payload of an event as the values of its action: an object is the body as it is, a single
// value is `{ value }`, and anything else (nothing, a list) sends nothing.
internal fun eventContext(event: String, payload: JsonElement?): ActionContext {
    val trigger = mapOf<String, JsonElement>("trigger" to JsonPrimitive(event))

    return when (payload) {
        is JsonObject -> trigger + ("values" to payload)
        is JsonNull, null -> trigger
        is JsonPrimitive -> trigger + ("values" to JsonObject(mapOf("value" to payload)))
        else -> trigger
    }
}
