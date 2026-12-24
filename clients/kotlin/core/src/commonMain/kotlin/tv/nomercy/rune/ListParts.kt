// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private const val NEXT = "next"

private fun componentListOf(value: JsonElement?): JsonArray? = (value as? JsonArray)
    ?.takeIf { list -> list.isNotEmpty() && list.all { it is JsonObject && it["component"].asString() != null } }

// The target's props with the next part added to each list of components. `next` is the new part's own.
internal fun appendProps(target: JsonObject, incoming: JsonObject): JsonObject {
    val entries = (target - NEXT).mapValues { (name, value) ->
        val list = componentListOf(value)
        val more = componentListOf(incoming[name])

        if (list != null && more != null) JsonArray(list + more) else value
    }
    val next = incoming[NEXT].asString() ?: return JsonObject(entries)

    return JsonObject(entries + (NEXT to JsonPrimitive(next)))
}

// The items of the loaded list that come after the last item of its fresh first part.
private fun loadedTail(loaded: JsonElement, fresh: JsonElement?): JsonArray? {
    val loadedList = componentListOf(loaded) ?: return null
    val freshList = componentListOf(fresh) ?: return null

    if (loadedList.size <= freshList.size) return null

    val place = loadedList.indexOf(freshList.last())

    return if (place == -1) null else componentListOf(JsonArray(loadedList.drop(place + 1)))
}

internal fun keepLoadedParts(loaded: JsonObject, fresh: JsonObject): JsonObject {
    if (fresh[NEXT].asString() == null) return fresh

    val tails = loaded.mapNotNull { (name, value) -> loadedTail(value, fresh[name])?.let { name to it } }

    if (tails.isEmpty()) return fresh

    val next = loaded[NEXT]?.let { mapOf(NEXT to it) }.orEmpty()

    return appendProps(fresh, JsonObject(tails.toMap() + next))
}

// The fresh slot, with the next parts a list had already loaded. An answer to another question starts again.
internal fun withLoadedParts(loaded: ReadSlot, fresh: ReadSlot): ReadSlot {
    if (loaded.key != fresh.key) return fresh

    val components = fresh.components.map { component ->
        val before = loaded.components.firstOrNull { it.props["id"] == component.props["id"] }

        if (before == null) component else component.withProps(keepLoadedParts(before.props, component.props))
    }

    return fresh.copy(components = components)
}
