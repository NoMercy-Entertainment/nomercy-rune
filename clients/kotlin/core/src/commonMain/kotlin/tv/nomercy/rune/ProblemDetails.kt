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

// A failed request is problem details, RFC 9457 (it replaces RFC 7807). This is the one reader of it:
// the twin of clients/web/core/src/problem.ts. A reader never throws: a body that is no problem details
// gives a problem made from the status alone.

public data class ProblemDetails(
    // The HTTP status (3.1.2).
    val status: Int,
    // 3.1.3. Without one: "the server answered <status>".
    val title: String,
    // 3.1.1. "about:blank" when the server sent none.
    val type: String,
    val detail: String? = null,
    val instance: String? = null,
    // An extension of the host server (3.2): the id support needs.
    val traceId: String? = null,
    // The field errors, from the list form or from the object form (3.2 and the host framework).
    val errors: List<ProblemError>,
)

private fun nonEmpty(value: JsonElement?): String? = value.asString()?.takeIf { it.isNotEmpty() }

// RFC 6901 6 and 3: "#/name", with "~" as "~0" and "/" as "~1", percent-encoded as a URI fragment.
private fun pointerOf(field: String): String {
    val escaped = field.replace("~", "~0").replace("/", "~1")
    val encoded = StringBuilder()

    for (byte in escaped.encodeToByteArray()) {
        val char = byte.toInt().toChar()

        if (byte >= 0 && ((char in 'a'..'z') || (char in 'A'..'Z') || (char in '0'..'9') || char in UNRESERVED)) {
            encoded.append(char)
        } else {
            encoded.append('%').append((byte.toInt() and BYTE).toString(HEX).uppercase().padStart(2, '0'))
        }
    }

    return "#/$encoded"
}

private fun unescape(segment: String): String {
    val bytes = mutableListOf<Byte>()
    var index = 0

    while (index < segment.length) {
        val char = segment[index]
        val code = if (char == '%' && index + 2 < segment.length) segment.substring(index + 1, index + 3).toIntOrNull(HEX) else null

        if (code != null) {
            bytes.add(code.toByte())
            index += 3
        } else {
            bytes.addAll(char.toString().encodeToByteArray().toList())
            index += 1
        }
    }

    return bytes.toByteArray().decodeToString().replace("~1", "/").replace("~0", "~")
}

// 3 (the example): [{ detail, pointer }]. An item with no detail text is left out (3.1: a wrong type is ignored).
private fun fromList(list: JsonArray): List<ProblemError> = list.mapNotNull { item ->
    val obj = item as? JsonObject ?: return@mapNotNull null
    val detail = obj["detail"].asString() ?: return@mapNotNull null

    ProblemError(detail = detail, pointer = obj["pointer"].asString() ?: "")
}

// The host framework's form: { "name": ["text", ...] }. The same errors, with the pointer of the field.
private fun fromObject(map: JsonObject): List<ProblemError> = map.flatMap { (field, texts) ->
    val items = if (texts is JsonArray) texts.toList() else listOf(texts)

    items.mapNotNull { text -> text.asString()?.let { ProblemError(detail = it, pointer = pointerOf(field)) } }
}

private fun errorsOf(value: JsonElement?): List<ProblemError> = when (value) {
    is JsonArray -> fromList(value)
    is JsonObject -> fromObject(value)
    else -> emptyList()
}

public fun readProblem(json: JsonElement?, status: Int): ProblemDetails {
    val body = json as? JsonObject ?: JsonObject(emptyMap())

    return ProblemDetails(
        status = status,
        title = nonEmpty(body["title"]) ?: "the server answered $status",
        type = nonEmpty(body["type"]) ?: "about:blank",
        detail = nonEmpty(body["detail"]),
        instance = nonEmpty(body["instance"]),
        traceId = nonEmpty(body["traceId"]),
        errors = errorsOf(body["errors"]),
    )
}

// The text for each wrong field, by the name of the field: what a form shows under the field.
// A pointer into the body of one segment ("#/name") names a field. A deeper pointer names no field of a form.
public fun fieldErrors(problem: ProblemDetails?): Map<String, Text> {
    val byField = LinkedHashMap<String, Text>()

    for ((detail, pointer) in problem?.errors.orEmpty()) {
        if (!pointer.startsWith("#/")) continue

        val segments = pointer.removePrefix("#/").split('/')

        if (segments.size != 1 || segments[0].isEmpty()) continue

        byField.getOrPut(unescape(segments[0])) { Text.Plain(detail) }
    }

    return byField
}

private const val UNRESERVED = "-._~"
private const val HEX = 16
private const val BYTE = 0xFF
