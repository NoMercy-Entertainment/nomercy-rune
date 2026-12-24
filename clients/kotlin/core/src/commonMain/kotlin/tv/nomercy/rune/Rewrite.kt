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

// What a visit decides for one component: take it out, give it new props, or leave it and look inside.
internal sealed interface Decision {
    data object Remove : Decision

    data object Inside : Decision

    class Replace(val props: JsonObject) : Decision
}

internal typealias Visit = (JsonObject) -> Decision

private fun isComponentData(value: JsonElement): Boolean =
    value is JsonObject && value["component"].asString() != null && value["props"] is JsonObject

private fun rewriteEntries(record: JsonObject, visit: Visit): List<Pair<String, JsonElement?>> =
    record.entries.map { (name, item) -> name to rewriteValue(item, visit) }

private fun present(entries: List<Pair<String, JsonElement?>>): JsonObject {
    val kept = LinkedHashMap<String, JsonElement>()

    for ((name, item) in entries) {
        if (item != null) kept[name] = item
    }

    return JsonObject(kept)
}

// An envelope or a list that lost something and has nothing left is gone too: it is null.
// Whatever did not change is returned as the same object, so a caller can compare by reference.
private fun rewriteValue(value: JsonElement, visit: Visit): JsonElement? {
    if (isComponentData(value)) {
        val envelope = value as JsonObject
        val props = envelope["props"] as JsonObject
        val rewritten = rewriteProps(props, visit) ?: return null

        return if (rewritten === props) {
            value
        } else {
            JsonObject(envelope + ("props" to rewritten))
        }
    }

    if (value is JsonArray) {
        val items = value.map { rewriteValue(it, visit) }

        if (items.indices.all { items[it] === value[it] }) return value

        val kept = items.filterNotNull()

        return if (kept.isEmpty()) null else JsonArray(kept)
    }

    if (value is JsonObject) {
        val entries = rewriteEntries(value, visit)

        if (entries.all { (name, item) -> item === value[name] }) return value

        return present(entries)
    }

    return value
}

internal fun rewriteProps(props: JsonObject, visit: Visit): JsonObject? {
    when (val decided = visit(props)) {
        is Decision.Remove -> return null
        is Decision.Replace -> return decided.props
        is Decision.Inside -> Unit
    }

    val entries = rewriteEntries(props, visit)

    if (entries.all { (name, item) -> item === props[name] }) return props

    // A component that lost a child it needs is gone, not left half empty.
    if (entries.any { it.second == null }) return null

    return present(entries)
}

internal fun ReadComponent.withProps(props: JsonObject): ReadComponent = when (this) {
    is ReadComponent.Unknown -> copy(props = props)
    is ReadComponent.Known -> copy(props = props)
}

internal fun rewriteSlot(slot: ReadSlot, visit: Visit): ReadSlot {
    val components = slot.components.mapNotNull { component ->
        val props = rewriteProps(component.props, visit)

        when {
            props == null -> null
            props === component.props -> component
            else -> component.withProps(props)
        }
    }

    val same = components.size == slot.components.size &&
        components.indices.all { components[it] === slot.components[it] }

    return if (same) slot else slot.copy(components = components)
}

private fun propsInValue(value: JsonElement, test: (JsonObject) -> Boolean): List<JsonObject> = when {
    isComponentData(value) -> propsThatPass((value as JsonObject).getValue("props") as JsonObject, test)
    value is JsonArray -> value.flatMap { propsInValue(it, test) }
    value is JsonObject -> value.values.flatMap { propsInValue(it, test) }
    else -> emptyList()
}

private fun propsThatPass(props: JsonObject, test: (JsonObject) -> Boolean): List<JsonObject> =
    if (test(props)) listOf(props) else props.values.flatMap { propsInValue(it, test) }

// The components of a slot, at any depth, whose props pass the test. It does not look inside one that passed.
internal fun propsIn(slot: ReadSlot, test: (JsonObject) -> Boolean): List<JsonObject> =
    slot.components.flatMap { propsThatPass(it.props, test) }
