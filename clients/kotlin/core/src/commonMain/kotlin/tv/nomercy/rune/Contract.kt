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

public data class FieldSpec(
    val type: String,
    val required: Boolean? = null,
    // The wire names of the components this field takes as children. Absent: any component.
    val accepts: List<String>? = null,
)

// An enum shape has values (the wire strings) and no fields.
public data class ShapeSpec(val fields: Map<String, FieldSpec>, val values: List<String>? = null)

public data class BaseSpec(
    val props: Map<String, String>,
    val shapes: Map<String, ShapeSpec>,
    val fieldTypes: List<String>,
)

public data class Contract(
    val version: Double,
    // The shapes the engine itself owns: a set's generated types import these.
    val engineShapes: List<String>,
    // One component on the wire: { component, props }.
    val envelope: ShapeSpec,
    val base: BaseSpec,
    val components: Map<String, ShapeSpec>,
    val shapes: Map<String, ShapeSpec>,
)

public class RuneContractError(public val path: String, message: String) : Exception("$path: $message")

// The engine reads these three answers, so every contract has to describe them.
private val REQUIRED_SHAPES = listOf("PageAnswer", "PageSlot", "WriteAnswer")
private val BUILT_IN_KINDS = listOf("string", "dateTime", "integer", "number", "boolean", "any", "text", "component")

private fun readRecord(value: JsonElement?, path: String): JsonObject =
    value as? JsonObject ?: throw RuneContractError(path, "is not an object")

private fun readNames(value: JsonElement?, path: String): List<String> {
    if (value !is JsonArray) throw RuneContractError(path, "is not a list")

    return value.mapIndexed { index, name ->
        name.asString() ?: throw RuneContractError("$path[$index]", "is not a string")
    }
}

private fun readField(value: JsonElement?, path: String): FieldSpec {
    val field = readRecord(value, path)
    val type = field["type"].asString() ?: throw RuneContractError("$path.type", "is not a string")
    val required = field["required"]

    if (required != null && !required.isBoolean()) throw RuneContractError("$path.required", "is not a boolean")

    return FieldSpec(
        type = type,
        required = required?.asBoolean(),
        accepts = field["accepts"]?.let { readNames(it, "$path.accepts") },
    )
}

private fun readShape(shape: JsonElement?, path: String): ShapeSpec {
    val record = readRecord(shape, path)

    if (record["values"] != null) return ShapeSpec(emptyMap(), readNames(record["values"], "$path.values"))

    val fields = readRecord(record["fields"], "$path.fields")

    return ShapeSpec(fields.mapValues { (field, spec) -> readField(spec, "$path.fields.$field") })
}

private fun readShapes(value: JsonElement?, path: String): Map<String, ShapeSpec> =
    readRecord(value, path).mapValues { (name, shape) -> readShape(shape, "$path.$name") }

private fun innerOf(kind: String): String? {
    val inner = kind.removePrefix("list<").takeIf { it != kind } ?: kind.removePrefix("map<").takeIf { it != kind }

    return inner?.takeIf { it.endsWith(">") && it.length > 1 }?.dropLast(1)
}

private fun checkKind(kind: String, shapes: Map<String, ShapeSpec>, path: String) {
    val inner = innerOf(kind)

    if (inner != null) {
        checkKind(inner, shapes, path)

        return
    }

    if (kind in BUILT_IN_KINDS || kind in shapes) return

    throw RuneContractError(path, "names a type '$kind' that the contract does not describe")
}

private fun checkShapes(group: Map<String, ShapeSpec>, shapes: Map<String, ShapeSpec>, path: String) {
    for ((name, shape) in group) {
        for ((field, spec) in shape.fields) {
            checkKind(spec.type, shapes, "$path.$name.fields.$field.type")
        }
    }
}

// Checks the form of the contract file, so the reader can trust it. Throws a RuneContractError with the path.
public fun readContract(json: JsonElement): Contract {
    val root = readRecord(json, "\$")
    val versionValue = root["version"]

    if (!versionValue.isNumber()) throw RuneContractError("\$.version", "is not a number")

    val base = readRecord(root["base"], "\$.base")
    val props = readRecord(base["props"], "\$.base.props").mapValues { (name, kind) ->
        kind.asString() ?: throw RuneContractError("\$.base.props.$name", "is not a string")
    }
    val contract = Contract(
        version = versionValue.asDouble() ?: 0.0,
        engineShapes = readNames(root["engineShapes"], "\$.engineShapes"),
        envelope = readShape(root["envelope"], "\$.envelope"),
        base = BaseSpec(
            props = props,
            shapes = readShapes(base["shapes"], "\$.base.shapes"),
            fieldTypes = readNames(base["fieldTypes"], "\$.base.fieldTypes"),
        ),
        components = readShapes(root["components"], "\$.components"),
        shapes = readShapes(root["shapes"], "\$.shapes"),
    )

    for (name in REQUIRED_SHAPES) {
        if (name !in contract.shapes) throw RuneContractError("\$.shapes.$name", "is missing")
    }

    checkShapes(contract.shapes, contract.shapes, "\$.shapes")
    checkShapes(contract.components, contract.shapes, "\$.components")
    checkShapes(contract.base.shapes, contract.shapes, "\$.base.shapes")

    for ((name, kind) in props) {
        checkKind(kind, contract.shapes, "\$.base.props.$name")
    }

    return contract
}
