// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.problems

import kotlin.reflect.KClass
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import tv.nomercy.rune.LoadState
import tv.nomercy.rune.ProblemDetails
import tv.nomercy.rune.ReadProblem

public interface Logger {
    public fun warn(message: String, fields: Map<String, Any?>): Unit
    public fun error(message: String, fields: Map<String, Any?>): Unit
}

public data class ProblemSource(public val name: String) {
    public companion object {
        public val Http: ProblemSource = ProblemSource("Http")
        public val Network: ProblemSource = ProblemSource("Network")
        public val Realtime: ProblemSource = ProblemSource("Realtime")
        public val Slot: ProblemSource = ProblemSource("Slot")
    }
}

public data class RuneProblem(public val source: ProblemSource, public val details: ProblemDetails)

private const val SERVER_ERROR = 500
private const val UNKNOWN_ICON = "unknownIcon"
internal const val NO_ANSWER = 0
private val bearer = Regex("""(?i)bearer\s+\S+""")

private fun lines(title: String, detail: String?, traceId: String?): String =
    listOfNotNull(title, detail, traceId).joinToString("\n")

public fun problemText(details: ProblemDetails): String = lines(details.title, details.detail, details.traceId)

public fun failedText(state: LoadState.Failed): String = lines(state.message, state.detail, state.traceId)

public class RuneProblems(
    private val log: Logger,
    internal val typePrefix: String,
    internal val networkFailure: KClass<out Exception>,
) {
    private val current = MutableStateFlow<RuneProblem?>(null)
    private val reportedSlots = mutableSetOf<String>()
    private val reportedBlocks = mutableSetOf<Pair<String, ReadProblem>>()
    private val reportedIcons = mutableSetOf<String>()

    public val latest: StateFlow<RuneProblem?> = current.asStateFlow()
    public val unsent: BlockReports = BlockReports(networkFailure)

    public fun report(source: ProblemSource, details: ProblemDetails, where: String = ""): Unit {
        current.value = RuneProblem(source, details)
        val fields = mapOf(
            "source" to source.name,
            "status" to details.status,
            "type" to details.type,
            "traceId" to details.traceId,
            "where" to where.substringBefore('?'),
        )
        val message = "problem: " + bearer.replace(details.title, "[redacted]")
        if (details.status >= SERVER_ERROR || details.status == NO_ANSWER) {
            log.error(message, fields)
        } else {
            log.warn(message, fields)
        }
    }

    public fun reportSlots(slots: Map<String, LoadState>): Unit {
        slots.forEach { (link, state) ->
            if (state !is LoadState.Failed) {
                reportedSlots.remove(link)
            } else if (reportedSlots.add(link)) {
                report(ProblemSource.Slot, slotDetails(state), link)
            }
        }
    }

    private fun slotDetails(state: LoadState.Failed) = ProblemDetails(
        NO_ANSWER,
        state.message,
        "$typePrefix:slot",
        state.detail,
        traceId = state.traceId,
        errors = emptyList(),
    )

    public fun reportBlocks(page: String, wrong: List<ReadProblem>): Unit {
        for (problem in wrong) {
            if (!reportedBlocks.add(page to problem)) continue
            val code = problem.kind.id
            log.warn("block: ${problem.message}", mapOf("code" to code, "page" to page, "where" to problem.path))
            unsent.add(BlockReport(code, page, problem.path, problem.message))
        }
    }

    public fun reportIcon(name: String): Unit {
        if (!reportedIcons.add(name)) return
        val message = "the app has no icon named $name"
        log.warn("icon: $message", mapOf("code" to UNKNOWN_ICON, "icon" to name))
        unsent.add(BlockReport(UNKNOWN_ICON, "", name, message))
    }

    public fun clear(): Unit {
        current.value = null
    }
}
