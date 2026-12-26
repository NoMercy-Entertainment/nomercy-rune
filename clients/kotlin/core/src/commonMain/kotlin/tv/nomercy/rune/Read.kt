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
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// unknownComponent, unknownField, badField and badChild come from reading an answer.
// badChild: a component in a place whose parent does not take it (the field's "accepts"). It is kept, and reported.
// unknownAction and noConfirmHandler come from running an action.
public enum class ProblemKind(public val id: String) {
    UnknownComponent("unknownComponent"),
    UnknownField("unknownField"),
    BadField("badField"),
    BadChild("badChild"),
    UnknownAction("unknownAction"),
    NoConfirmHandler("noConfirmHandler"),
}

// A thing wrong in an answer that was read (not the problem details of a failed request: see Problem.kt).
public data class ReadProblem(val kind: ProblemKind, val path: String, val message: String)

public data class ReadResult<T>(val value: T, val problems: List<ReadProblem>)

public sealed interface ReadComponent {
    public val component: String
    public val props: JsonObject

    public data class Unknown(override val component: String, override val props: JsonObject) : ReadComponent

    public data class Known(
        override val component: String,
        override val props: JsonObject,
        val usable: Boolean,
    ) : ReadComponent
}

public data class ReadSlot(
    val key: List<String>,
    val link: String,
    val components: List<ReadComponent>,
    val plugin: String? = null,
    val body: JsonElement? = null,
    val update: List<UpdateRule>? = null,
)

public data class ReadPage(
    val key: List<String>,
    val slots: List<ReadSlot>,
    val title: Text? = null,
    val words: Translations? = null,
)

// Thrown when the top level is not an answer of the kind asked for. Answer content never throws.
public class RuneReadError(message: String) : Exception(message)

private class Walk(val contract: Contract) {
    val problems = mutableListOf<ReadProblem>()
}

private class Part(val value: JsonElement, val ok: Boolean)

private fun typeName(value: JsonElement): String = when {
    value is JsonNull -> "null"
    value is JsonArray -> "a list"
    value is JsonObject -> "an object"
    value.isNumber() -> "a number"
    value.isBoolean() -> "a boolean"
    else -> "a string"
}

private fun report(walk: Walk, kind: ProblemKind, path: String, message: String) {
    walk.problems.add(ReadProblem(kind, path, message))
}

private fun bad(walk: Walk, path: String, message: String, value: JsonElement): Part {
    report(walk, ProblemKind.BadField, path, message)

    return Part(value, false)
}

// drop: inside component props a list entry that does not fit is left out. The answer's own lists keep every entry.
private fun readFields(value: JsonElement, spec: ShapeSpec, path: String, walk: Walk, drop: Boolean = false): Part {
    if (value !is JsonObject) return bad(walk, path, "is ${typeName(value)}, not an object", value)

    var ok = true
    val entries = LinkedHashMap<String, JsonElement>()

    for ((name, item) in value) {
        val field = spec.fields[name]

        if (field == null) {
            report(walk, ProblemKind.UnknownField, "$path.$name", "is not in the contract")
            entries[name] = item

            continue
        }

        // A null on an optional field is the same as no field.
        if (item is JsonNull && field.required != true) continue

        val part = readKind(item, field.type, "$path.$name", walk, field.accepts, drop)

        ok = ok && part.ok
        entries[name] = part.value
    }

    for ((name, field) in spec.fields) {
        if (field.required != true || name in value) continue

        report(walk, ProblemKind.BadField, "$path.$name", "is required and missing")
        ok = false
    }

    return Part(JsonObject(entries), ok)
}

// The component as the reader keeps it inside the answer: { component, props, known, usable }.
private fun readEnvelope(component: String, props: JsonObject, known: Boolean, usable: Boolean?): JsonObject {
    val entries = linkedMapOf(
        "component" to JsonPrimitive(component),
        "props" to props,
        "known" to JsonPrimitive(known),
    )

    if (usable != null) entries["usable"] = JsonPrimitive(usable)

    return JsonObject(entries)
}

private fun readComponent(value: JsonElement, path: String, walk: Walk, accepts: List<String>?): Part {
    fun unreadable(message: String): Part {
        report(walk, ProblemKind.BadField, path, message)

        return Part(readEnvelope("", JsonObject(emptyMap()), known = false, usable = null), false)
    }

    if (value !is JsonObject) return unreadable("is ${typeName(value)}, not { component, props }")

    val component = value["component"].asString()
    val props = value["props"]

    if (component == null || props !is JsonObject) return unreadable("is not { component, props }")

    for (name in value.keys) {
        if (name != "component" && name != "props") {
            report(walk, ProblemKind.UnknownField, "$path.$name", "is not part of a component")
        }
    }

    if (accepts != null && component !in accepts) {
        val takes = accepts.joinToString(", ")

        report(
            walk,
            ProblemKind.BadChild,
            path,
            "component '$component' is not a child its parent takes ($takes)",
        )
    }

    val spec = walk.contract.components[component]

    if (spec == null) {
        report(walk, ProblemKind.UnknownComponent, path, "component '$component' is not in the contract")

        return Part(readEnvelope(component, props, known = false, usable = null), true)
    }

    val read = readFields(props, spec, "$path.props", walk, true)

    return Part(readEnvelope(component, read.value as JsonObject, known = true, usable = read.ok), true)
}

private fun isTextValue(value: JsonElement?): Boolean =
    value.asString() != null ||
        (value is JsonObject && value["key"].asString() != null && value.keys.all { it == "key" || it == "values" })

// The kinds that are one value: the check, and the words for a problem.
private fun scalarCheck(kind: String): Pair<(JsonElement) -> Boolean, String>? = when (kind) {
    "string" -> Pair({ v -> v.asString() != null }, "a string")
    "dateTime" -> Pair({ v -> v.asString() != null }, "a dateTime")
    "integer" -> Pair({ v -> v.isInteger() }, "an integer")
    "number" -> Pair({ v -> v.isNumber() }, "a number")
    "boolean" -> Pair({ v -> v.isBoolean() }, "a boolean")
    "text" -> Pair({ v -> isTextValue(v) }, "a text (a string, or { key, values })")
    else -> null
}

private fun innerKind(kind: String, word: String): String? =
    kind.takeIf { it.startsWith("$word<") && it.endsWith(">") && it.length > word.length + 2 }
        ?.removePrefix("$word<")?.dropLast(1)

private fun readKind(value: JsonElement, kind: String, path: String, walk: Walk, accepts: List<String>?, drop: Boolean = false): Part {
    if (kind == "any") return Part(value, true)

    val scalar = scalarCheck(kind)

    if (scalar != null) {
        return if (scalar.first(value)) Part(value, true) else bad(walk, path, "is not ${scalar.second}", value)
    }

    if (kind == "component") return readComponent(value, path, walk, accepts)

    val list = innerKind(kind, "list")

    if (list != null) return readList(value, list, path, walk, accepts, drop)

    val map = innerKind(kind, "map")

    if (map != null) return readMap(value, map, path, walk, accepts, drop)

    return readShape(value, kind, path, walk, drop)
}

private fun readList(value: JsonElement, item: String, path: String, walk: Walk, accepts: List<String>?, drop: Boolean): Part {
    if (value !is JsonArray) return bad(walk, path, "is not a list", value)

    val parts = value.mapIndexed { index, entry -> readKind(entry, item, "$path[$index]", walk, accepts, drop) }
    val shape = walk.contract.shapes[item]

    // A newer server may send a list entry this client cannot read: drop it, keep the rest.
    if (drop && shape != null && shape.values == null) return Part(JsonArray(parts.filter { it.ok }.map { it.value }), true)

    return Part(JsonArray(parts.map { it.value }), parts.all { it.ok })
}

private fun readMap(value: JsonElement, item: String, path: String, walk: Walk, accepts: List<String>?, drop: Boolean): Part {
    if (value !is JsonObject) return bad(walk, path, "is not a map", value)

    val parts = value.entries.map { (name, entry) -> name to readKind(entry, item, "$path.$name", walk, accepts, drop) }

    return Part(JsonObject(parts.associate { (name, part) -> name to part.value }), parts.all { it.second.ok })
}

private fun readShape(value: JsonElement, kind: String, path: String, walk: Walk, drop: Boolean): Part {
    val shape = walk.contract.shapes[kind]
        ?: return bad(walk, path, "the contract names a type '$kind' it does not describe", value)

    val values = shape.values

    if (values != null) {
        val text = value.asString()

        if (text == null || text !in values) bad(walk, path, "is not one of ${values.joinToString(", ")}", value)

        return Part(value, true)
    }

    return readFields(value, shape, path, walk, drop)
}

// The items that convert. Items that fail already have a problem in the list.
private fun <T : Any> keep(items: JsonElement?, convert: (JsonElement) -> T?): List<T> =
    (items as? JsonArray).orEmpty().mapNotNull(convert)

private fun toReadComponent(value: JsonElement): ReadComponent? {
    if (value !is JsonObject) return null

    val component = value["component"].asString()
    val props = value["props"] as? JsonObject
    val known = value["known"].asBoolean()

    if (component == null || props == null || known == null) return null

    if (!known) return ReadComponent.Unknown(component, props)

    return value["usable"].asBoolean()?.let { ReadComponent.Known(component, props, it) }
}

private fun isStringList(value: JsonElement?): Boolean = value is JsonArray && value.all { it.asString() != null }

private fun isRemoved(value: JsonElement): Boolean =
    value is JsonObject && value["shows"].asString() != null && (value["data"] == null || value["data"].asString() != null)

private fun isChange(value: JsonElement?): Boolean {
    if (value !is JsonObject) return false

    val changed = value["changed"]
    val updated = value["updated"]
    val removed = value["removed"]

    return (changed == null || isStringList(changed)) &&
        (updated == null || isStringList(updated)) &&
        (removed == null || (removed is JsonArray && removed.all(::isRemoved)))
}

private fun slotOf(props: JsonObject): ReadSlot {
    val update = props["update"]

    return ReadSlot(
        key = keep(props["key"]) { it.asString() },
        link = props["link"].asString() ?: "",
        components = keep(props["components"], ::toReadComponent),
        plugin = props["plugin"].asString(),
        body = props["body"],
        update = if (update is JsonArray) keep(update) { UpdateRule.fromJson(it) } else null,
    )
}

private fun shapeOf(contract: Contract, name: String): ShapeSpec =
    contract.shapes[name] ?: throw RuneReadError("the contract has no shape '$name'")

private fun readTop(json: JsonElement, contract: Contract, shape: String, walk: Walk): JsonObject =
    readFields(json, shapeOf(contract, shape), "\$", walk).value as? JsonObject ?: JsonObject(emptyMap())

public fun readSlot(json: JsonElement, contract: Contract): ReadResult<ReadSlot> {
    if (json !is JsonObject || json["components"] !is JsonArray) {
        throw RuneReadError("\$ is not a slot answer (an object with components)")
    }

    val walk = Walk(contract)

    return ReadResult(slotOf(readTop(json, contract, "PageSlot", walk)), walk.problems)
}

public fun readPage(json: JsonElement, contract: Contract): ReadResult<ReadPage> {
    if (json !is JsonObject || json["slots"] !is JsonArray) {
        throw RuneReadError("\$ is not a page answer (an object with slots)")
    }

    val walk = Walk(contract)
    val props = readTop(json, contract, "PageAnswer", walk)
    val title = props["title"]

    return ReadResult(
        ReadPage(
            key = keep(props["key"]) { it.asString() },
            slots = keep(props["slots"]) { it as? JsonObject }.map(::slotOf),
            title = if (isTextValue(title)) Text.fromJson(title) else null,
            words = Translations.fromJson(props["words"]),
        ),
        walk.problems,
    )
}

public fun readWriteAnswer(json: JsonElement, contract: Contract): ReadResult<WriteAnswer> {
    if (json !is JsonObject || "status" !in json) {
        throw RuneReadError("\$ is not a write answer (an object with status)")
    }

    val walk = Walk(contract)
    val props = readTop(json, contract, "WriteAnswer", walk)
    val message = props["message"]
    val change = props["change"]

    return ReadResult(
        WriteAnswer(
            status = props["status"].asString() ?: "",
            message = if (isTextValue(message)) Text.fromJson(message) else null,
            change = if (isChange(change)) Change.fromJson(change) else null,
            words = Translations.fromJson(props["words"]),
        ),
        walk.problems,
    )
}
