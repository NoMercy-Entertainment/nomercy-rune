// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.problems

import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import tv.nomercy.rune.Transport
import tv.nomercy.rune.TransportRequest

private const val MOST_PER_CALL = 50

public data class BlockReport(
    public val code: String,
    public val page: String,
    public val where: String,
    public val message: String,
) {
    public fun toJson(): JsonObject = buildJsonObject {
        put("code", code)
        put("page", page)
        put("where", where)
        put("message", message)
    }
}

public class BlockReports(private val networkFailure: KClass<out Exception>) {
    private val waiting = Channel<BlockReport>(MOST_PER_CALL, BufferOverflow.DROP_OLDEST)

    public fun add(report: BlockReport): Unit {
        waiting.trySend(report)
    }

    public suspend fun sendTo(path: String, transport: Transport): Unit {
        for (first in waiting) {
            val rest = generateSequence { waiting.tryReceive().getOrNull() }.take(MOST_PER_CALL - 1)
            val body = JsonArray((listOf(first) + rest).map(BlockReport::toJson))
            val request = TransportRequest("POST", path, body, emptyMap())
            runCatching { transport(request) }.onFailure { failure ->
                if (failure is CancellationException || !networkFailure.isInstance(failure)) throw failure
            }
        }
    }
}
