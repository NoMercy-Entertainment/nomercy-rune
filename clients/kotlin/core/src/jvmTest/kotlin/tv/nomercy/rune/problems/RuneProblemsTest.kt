// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.problems

import java.io.IOException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import tv.nomercy.rune.LoadState
import tv.nomercy.rune.Transport
import tv.nomercy.rune.TransportRequest
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.parseRune
import tv.nomercy.rune.realtime.RealtimeLink
import tv.nomercy.rune.realtime.RealtimeMethod
import tv.nomercy.rune.realtime.RealtimeState

internal class ProblemLog : Logger {
    val warnings = mutableListOf<Map<String, Any?>>()
    val errors = mutableListOf<Map<String, Any?>>()
    val messages = mutableListOf<String>()

    override fun warn(message: String, fields: Map<String, Any?>) {
        warnings += fields
        messages += message
    }

    override fun error(message: String, fields: Map<String, Any?>) {
        errors += fields
        messages += message
    }

    val problems = RuneProblems(this, "urn:example", IOException::class)
}

private const val UNAVAILABLE = 503
private const val REFUSED = 401
private const val OK = 200

internal class RuneProblemsTest {
    private val log = ProblemLog()
    private val problems = log.problems
    private val path = "/orders"
    private val request = TransportRequest("GET", "$path?key=hidden", null, mapOf("Authorization" to "hidden"))
    private val reported get() = checkNotNull(problems.latest.value)

    private suspend fun answer(status: Int): TransportResponse {
        val body = parseRune("""{"title":"Rejected Bearer hidden","detail":"later","traceId":"ref"}""")
        val transport: Transport = { TransportResponse(status, body) }
        return transport.reportingTo(problems)(request)
    }

    @Test
    fun serverErrorKeepsDetailsButLogsNoCredentials() = runTest {
        assertEquals(UNAVAILABLE, answer(UNAVAILABLE).status)
        assertEquals(ProblemSource.Http, reported.source)
        assertEquals("Rejected Bearer hidden\nlater\nref", problemText(reported.details))
        assertEquals("Rejected Bearer hidden", problemText(reported.details.copy(detail = null, traceId = null)))
        assertEquals(UNAVAILABLE, log.errors.single()["status"])
        assertEquals(path, log.errors.single()["where"])
        assertFalse("hidden" in log.messages.toString() + log.errors)
    }

    @Test
    fun clientErrorWarnsAndSuccessLeavesClearedSurfaceAlone() = runTest {
        answer(REFUSED)
        assertEquals(REFUSED, log.warnings.single()["status"])
        problems.clear()
        answer(OK)
        assertNull(problems.latest.value)
        assertEquals(1, log.messages.size)
    }

    @Test
    fun missingAnswerAndIoFailureAreNetworkProblems() = runTest {
        val absent: Transport = { TransportResponse(0, JsonNull) }
        absent.reportingTo(problems)(request)
        assertEquals(ProblemSource.Network, reported.source)
        val failure = IOException("offline")
        val transport: Transport = { throw failure }
        assertSame(failure, assertFailsWith<IOException> { transport.reportingTo(problems)(request) })
        assertEquals(ProblemSource.Network, reported.source)
        assertEquals(0, reported.details.status)
        assertEquals("offline", reported.details.title)
        assertEquals(2, log.errors.size)
    }

    @Test
    fun cancellationAndUnrelatedErrorsPassThroughSilently() = runTest {
        val canceled: Transport = { throw CancellationException() }
        val broken: Transport = { error("invalid") }
        assertFailsWith<CancellationException> { canceled.reportingTo(problems)(request) }
        assertFailsWith<IllegalStateException> { broken.reportingTo(problems)(request) }
        assertNull(problems.latest.value)
        assertEquals(emptyList(), log.messages)
    }

    @Test
    fun linkFailureIsReportedAndRethrown() = runTest {
        val failure = IOException("closed")
        val link = object : RealtimeLink {
            override suspend fun invoke(method: RealtimeMethod, argument: String): String = throw failure
            override fun onMessage(handler: (String) -> Unit) = Unit
            override fun onState(handler: (RealtimeState) -> Unit) = Unit
        }
        val wrapped = link.reportingTo(problems)
        assertSame(failure, assertFailsWith<IOException> { wrapped.invoke(RealtimeMethod.Join, "room") })
        assertEquals(ProblemSource.Realtime, reported.source)
        assertEquals("Join", log.errors.single()["where"])
    }

    @Test
    fun slotReportsOnceUntilRecovery() {
        val failed = LoadState.Failed("missing", {}, "later", "ref")
        val slots = mapOf(path to failed)
        repeat(2) { problems.reportSlots(slots) }
        assertEquals(1, log.errors.size)
        assertEquals(ProblemSource.Slot, reported.source)
        assertEquals("missing\nlater\nref", failedText(failed))
        assertEquals(failedText(failed), problemText(reported.details))
        problems.reportSlots(mapOf(path to LoadState.Ready))
        problems.reportSlots(slots)
        assertEquals(2, log.errors.size)
    }
}
