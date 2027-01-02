// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.query

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.test.runTest
import tv.nomercy.rune.ClientOptions
import tv.nomercy.rune.FakeClock
import tv.nomercy.rune.FakeServer
import tv.nomercy.rune.RuneReadError
import tv.nomercy.rune.Transport
import tv.nomercy.rune.TransportRequest
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.createRuneClient
import tv.nomercy.rune.parseRune
import tv.nomercy.rune.readAnswerFile
import tv.nomercy.rune.readPage
import tv.nomercy.rune.referenceContract

private const val OK = 200
private const val MISSING = 404
private const val FAILED = 500

internal class LastPageTest {
    private val link = "/shop"
    private val page = readAnswerFile("shop.json")
    private val empty = parseRune("""{"slots":[{"components":[{"component":" ","props":{}}]}]}""")
    private val request = TransportRequest("GET", link, null, emptyMap())
    private val dropped = mutableListOf<String>()

    private fun guarded(transport: Transport) = transport.forPage(link) { dropped += it }

    @Test
    fun onlyMatchingReadsRejectEmptySuccess() = runTest {
        val response = TransportResponse(OK, empty)
        val send = guarded { response }
        assertSame(response, send(request.copy(method = "POST")))
        assertSame(response, send(request.copy(url = "/other")))
        assertFailsWith<RuneReadError> { send(request) }
        assertEquals(listOf(link), dropped)
    }

    @Test
    fun timeoutInvalidatesOnlyAfterThirtySeconds() = runTest {
        val send = guarded { awaitCancellation() }
        assertFailsWith<RuneReadError> { send(request) }
        assertEquals(30_000L, testScheduler.currentTime)
        assertEquals(listOf(link), dropped)
    }

    @Test
    fun missingPageBecomesReadErrorAndOtherFailuresPassThrough() = runTest {
        val missing = parseRune("""{"title":"Missing","detail":"later","traceId":"ref"}""")
        val send = guarded { TransportResponse(MISSING, missing) }
        assertEquals("Missing\nlater\nref", assertFailsWith<RuneReadError> { send(request) }.message)
        val failed = TransportResponse(FAILED, empty)
        assertSame(failed, guarded { failed }(request))
        assertEquals(emptyList(), dropped)
    }

    @Test
    fun excludedOrEmptyPagesCannotSeedTheStoreAndFailedRefreshKeepsIt() = runTest {
        val contract = referenceContract()
        val client = createRuneClient(ClientOptions(guarded(FakeServer().transport), contract, FakeClock(), this))
        client.startOnLast(link, { false }) { error("excluded") }
        client.startOnLast(link, { true }) { KeptPage(it, "", empty) }
        assertNull(client.store.snapshot.value.page)
        client.startOnLast(link, { true }) { KeptPage(it, "", page) }
        val expected = readPage(page, contract).value
        assertEquals(expected, client.store.snapshot.value.page)
        client.open(link)
        assertEquals(expected, client.store.snapshot.value.page)
        client.close()
    }
}
