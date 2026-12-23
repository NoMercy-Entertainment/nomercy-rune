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
            JsonObject(mapOf("component" to envelope.getValue("component"), "props" to rewritten))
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

private fun someValue(value: JsonElement, test: (JsonObject) -> Boolean): Boolean = when {
    isComponentData(value) -> someProps((value as JsonObject).getValue("props") as JsonObject, test)
    value is JsonArray -> value.any { someValue(it, test) }
    value is JsonObject -> value.values.any { someValue(it, test) }
    else -> false
}

// Is there a component, at any depth, whose props pass the test?
internal fun someProps(props: JsonObject, test: (JsonObject) -> Boolean): Boolean =
    test(props) || props.values.any { someValue(it, test) }

internal fun slotHolds(slot: ReadSlot, test: (JsonObject) -> Boolean): Boolean =
    slot.components.any { someProps(it.props, test) }
