// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.query

import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.NOT_FOUND
import tv.nomercy.rune.RuneClient
import tv.nomercy.rune.RuneReadError
import tv.nomercy.rune.Transport
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.asObject
import tv.nomercy.rune.asString
import tv.nomercy.rune.isSuccess
import tv.nomercy.rune.problems.problemText
import tv.nomercy.rune.readProblem

public const val PAGE_TIMEOUT_MS: Long = 30_000L

private fun JsonElement.isPagePart(): Boolean {
    if (this !is JsonObject || get("props") !is JsonObject) return false
    return !get("component").asString().isNullOrBlank()
}

public fun JsonElement.hasPageParts(): Boolean {
    val slots = asObject()?.get("slots") as? JsonArray ?: return false
    return slots.any { slot ->
        val parts = slot.asObject()?.get("components") as? JsonArray
        parts?.any { it.isPagePart() } == true
    }
}

public fun Transport.forPage(link: String, invalidate: (String) -> Unit): Transport = { request ->
    if (request.method != "GET" || request.url != link) {
        this(request)
    } else {
        val send = this
        val answer = withTimeoutOrNull(PAGE_TIMEOUT_MS) { send(request) }
        answer.requirePage(link, invalidate)
    }
}

private fun TransportResponse?.requirePage(link: String, invalidate: (String) -> Unit): TransportResponse {
    if (this != null) {
        if (status == NOT_FOUND) throw RuneReadError(problemText(readProblem(json, status)))
        if (!isSuccess(status) || json.hasPageParts()) return this
    }
    invalidate(link)
    throw RuneReadError("")
}

public fun RuneClient.startOnLast(
    link: String,
    canKeep: (String) -> Boolean,
    openPage: (String) -> KeptPage?,
): RuneClient {
    if (!canKeep(link)) return this
    val last = openPage(link)?.json?.takeIf { it.hasPageParts() } ?: return this
    runCatching { store.setPage(last) }.onFailure { failure ->
        if (failure !is RuneReadError) throw failure
    }
    return this
}
