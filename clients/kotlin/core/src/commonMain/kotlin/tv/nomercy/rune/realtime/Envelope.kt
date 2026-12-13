// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.realtime

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import tv.nomercy.rune.ProblemDetails
import tv.nomercy.rune.asBoolean
import tv.nomercy.rune.asList
import tv.nomercy.rune.asLong
import tv.nomercy.rune.asObject
import tv.nomercy.rune.asString
import tv.nomercy.rune.parseRune
import tv.nomercy.rune.readProblem

/**
 * One message of the realtime connection, both ways. [topic] is the room it belongs to;
 * [version] is the version of the data in that room, so an old message can be skipped.
 */
public data class Envelope(
    val topic: String,
    val event: String,
    val payload: JsonElement? = null,
    val version: Long? = null,
) {
    public fun toJson(): JsonObject = buildJsonObject {
        put("topic", JsonPrimitive(topic))
        put("event", JsonPrimitive(event))
        payload?.let { put("payload", it) }
        version?.let { put("version", JsonPrimitive(it)) }
    }
}

/** The server's answer to a resync, for one room: the messages since the version asked, or "load again". */
public data class RoomResync(val room: String, val reload: Boolean, val envelopes: List<Envelope>)

/** The answer to a command: it was done, or refused with the reason. */
public sealed interface RealtimeReply {
    public data class Accepted(val payload: JsonElement?) : RealtimeReply

    public data class Refused(val problem: ProblemDetails) : RealtimeReply
}

private fun read(text: String): JsonElement? = runCatching { parseRune(text) }.getOrNull()

private fun envelopeOf(json: JsonElement?): Envelope? {
    val obj = json.asObject() ?: return null
    val topic = obj["topic"].asString() ?: return null
    val event = obj["event"].asString() ?: return null

    return Envelope(topic, event, obj["payload"], obj["version"].asLong())
}

/** A message the server sent, or null when the text is not one. */
public fun readEnvelope(text: String): Envelope? = envelopeOf(read(text))

/** The rooms of a resync answer; a room that is not readable is left out. */
public fun readResync(text: String): List<RoomResync> =
    read(text).asList { item ->
        val obj = item.asObject()
        val room = obj?.get("room").asString()

        if (obj == null || room == null) {
            null
        } else {
            RoomResync(room, obj["reload"].asBoolean() == true, obj["envelopes"].asList(::envelopeOf) ?: emptyList())
        }
    } ?: emptyList()

/** The server's reply to a command. A reply that is not readable is a refusal. */
public fun readReply(text: String): RealtimeReply {
    val obj = read(text).asObject()

    if (obj?.get("status").asString() == "accepted") return RealtimeReply.Accepted(obj?.get("payload"))

    val problem = obj?.get("problem").asObject()

    return RealtimeReply.Refused(readProblem(problem, problem?.get("status").asLong()?.toInt() ?: 0))
}
