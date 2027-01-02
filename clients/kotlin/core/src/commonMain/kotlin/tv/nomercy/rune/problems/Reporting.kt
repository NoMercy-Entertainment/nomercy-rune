// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.problems

import kotlinx.coroutines.CancellationException
import tv.nomercy.rune.ProblemDetails
import tv.nomercy.rune.Transport
import tv.nomercy.rune.isSuccess
import tv.nomercy.rune.readProblem
import tv.nomercy.rune.realtime.RealtimeLink
import tv.nomercy.rune.realtime.RealtimeMethod

private fun RuneProblems.noAnswer(source: ProblemSource, title: String, where: String) {
    val type = "$typePrefix:${source.name.lowercase()}"
    report(source, ProblemDetails(NO_ANSWER, title, type, errors = emptyList()), where)
}

private inline fun <Answer> RuneProblems.reported(source: ProblemSource, where: String, call: () -> Answer): Answer =
    runCatching(call).onFailure { failure ->
        if (failure !is Exception || failure is CancellationException) throw failure
        if (source != ProblemSource.Network || networkFailure.isInstance(failure)) {
            noAnswer(source, failure.message ?: failure::class.simpleName.orEmpty(), where)
        }
    }.getOrThrow()

public fun Transport.reportingTo(problems: RuneProblems): Transport = { request ->
    val where = request.url.substringBefore('?')
    val response = problems.reported(ProblemSource.Network, where) { this(request) }
    when {
        response.status == NO_ANSWER -> problems.noAnswer(ProblemSource.Network, "no answer", where)
        !isSuccess(response.status) -> problems.report(ProblemSource.Http, readProblem(response.json, response.status), where)
    }
    response
}

public fun RealtimeLink.reportingTo(problems: RuneProblems): RealtimeLink {
    val inner = this
    return object : RealtimeLink by inner {
        override suspend fun invoke(method: RealtimeMethod, argument: String): String =
            problems.reported(ProblemSource.Realtime, method.name) { inner.invoke(method, argument) }
    }
}
