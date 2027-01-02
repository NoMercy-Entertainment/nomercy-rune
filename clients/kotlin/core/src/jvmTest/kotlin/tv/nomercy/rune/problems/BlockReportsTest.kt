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
import kotlin.test.assertNull
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.jsonArray
import tv.nomercy.rune.ProblemKind
import tv.nomercy.rune.ReadProblem
import tv.nomercy.rune.TransportRequest
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.parseRune

private const val CAPACITY = 50
private const val RECEIVED = 204

internal class BlockReportsTest {
    private val log = ProblemLog()
    private val problems = log.problems
    private val wrong = ReadProblem(ProblemKind.BadField, "page.slots[0]", "wrong type")
    private val endpoint = "/reports"
    private val sent = mutableListOf<TransportRequest>()
    private val accepted = TransportResponse(RECEIVED, JsonNull)

    @Test
    fun blockIdentityIncludesThePageAndTheProblem() {
        val unknown = ReadProblem(ProblemKind.UnknownComponent, "page.slots[1]", "unknown")
        problems.reportBlocks("/one", listOf(wrong, wrong, unknown))
        problems.reportBlocks("/two", listOf(wrong))
        assertEquals(listOf("badField", "unknownComponent", "badField"), log.warnings.map { it["code"] })
        assertEquals(listOf("/one", "/one", "/two"), log.warnings.map { it["page"] })
        assertEquals(wrong.path, log.warnings.first()["where"])
        assertNull(problems.latest.value)
    }

    @Test
    fun failedDeliveryDoesNotRepeatBlocksOrPreventLaterIcons() = runTest {
        backgroundScope.launch {
            problems.unsent.sendTo(endpoint) { request ->
                sent += request
                if (sent.size == 1) throw IOException("offline")
                accepted
            }
        }
        problems.reportBlocks("/orders", listOf(wrong))
        runCurrent()
        problems.reportBlocks("/orders", listOf(wrong))
        repeat(2) { problems.reportIcon("parcel") }
        runCurrent()
        assertEquals(listOf("POST" to endpoint, "POST" to endpoint), sent.map { it.method to it.url })
        assertEquals(
            parseRune("""[{"code":"badField","page":"/orders","where":"page.slots[0]","message":"wrong type"}]"""),
            sent.first().body,
        )
        assertEquals(
            parseRune("""[{"code":"unknownIcon","page":"","where":"parcel","message":"the app has no icon named parcel"}]"""),
            sent.last().body,
        )
        assertEquals("parcel", log.warnings.last()["icon"])
        assertEquals(2, log.warnings.size)
        assertNull(problems.latest.value)
    }

    @Test
    fun overflowDropsOldestAndSendsOneBoundedBatch() = runTest {
        repeat(CAPACITY + 1) { problems.reportIcon("item$it") }
        backgroundScope.launch {
            problems.unsent.sendTo(endpoint) { request ->
                sent += request
                accepted
            }
        }
        runCurrent()
        val batch = checkNotNull(sent.single().body).jsonArray
        assertEquals(CAPACITY, batch.size)
        assertEquals(BlockReport("unknownIcon", "", "item1", "the app has no icon named item1").toJson(), batch.first())
    }
}
