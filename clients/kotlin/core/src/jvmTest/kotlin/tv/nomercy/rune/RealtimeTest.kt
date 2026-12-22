// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import tv.nomercy.rune.realtime.Envelope
import tv.nomercy.rune.realtime.Realtime
import tv.nomercy.rune.realtime.RealtimeLink
import tv.nomercy.rune.realtime.RealtimeMethod
import tv.nomercy.rune.realtime.RealtimeReply
import tv.nomercy.rune.realtime.RealtimeState

// A connection the test drives: it records every call and answers what the test tells it to.
private class FakeLink : RealtimeLink {
    val calls = mutableListOf<Pair<RealtimeMethod, String>>()
    val answers = mutableMapOf<RealtimeMethod, String>()
    private var message: (String) -> Unit = {}
    private var state: (RealtimeState) -> Unit = {}

    override suspend fun invoke(method: RealtimeMethod, argument: String): String {
        calls += method to argument
        return answers[method] ?: "null"
    }

    override fun onMessage(handler: (String) -> Unit) {
        message = handler
    }

    override fun onState(handler: (RealtimeState) -> Unit) {
        state = handler
    }

    fun push(text: String) = message(text)

    fun TestScope.goes(next: RealtimeState) {
        state(next)
        runCurrent()
    }
}

private fun like(version: Long) =
    """{"topic":"room-a","event":"changed","payload":{"n":$version},"version":$version}"""

class RealtimeTest {
    private val link = FakeLink()

    @Test
    fun `joins a room at once when it is online, and remembers it`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        with(link) { goes(RealtimeState.Online) }

        realtime.join("room-a")

        assertEquals(listOf(RealtimeMethod.Join to """["room-a"]"""), link.calls)
        assertEquals(listOf("room-a"), realtime.rooms())
    }

    @Test
    fun `only remembers a room while it is offline, and joins it when the link comes up`() = runTest {
        val realtime = Realtime(link, backgroundScope)

        realtime.join("room-a")
        assertEquals(emptyList(), link.calls)

        with(link) { goes(RealtimeState.Online) }

        assertEquals(listOf(RealtimeMethod.Join to """["room-a"]"""), link.calls)
    }

    @Test
    fun `gives a room its messages and skips one with an old version`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        val seen = mutableListOf<Long?>()
        realtime.on("room-a") { seen += it.version }

        link.push(like(2))
        link.push(like(1))
        link.push(like(2))
        link.push(like(3))

        assertEquals(listOf<Long?>(2, 3), seen)
    }

    @Test
    fun `ignores a text that is not a message`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        val seen = mutableListOf<Envelope>()
        realtime.on("room-a") { seen += it }

        link.push("not json")
        link.push("""{"topic":"room-a"}""")

        assertEquals(emptyList(), seen)
    }

    @Test
    fun `after a dropped link joins every room again in one call, then asks for what it missed`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        val seen = mutableListOf<Long?>()
        realtime.on("room-a") { seen += it.version }
        with(link) { goes(RealtimeState.Online) }
        realtime.join("room-a")
        realtime.join("room-b")
        link.push(like(4))
        link.calls.clear()

        with(link) { goes(RealtimeState.Reconnecting) }
        link.answers[RealtimeMethod.Resync] = """[{"room":"room-a","envelopes":[${like(5)},${like(6)}]}]"""
        with(link) { goes(RealtimeState.Online) }

        assertEquals(
            listOf(RealtimeMethod.Join to """["room-a","room-b"]""", RealtimeMethod.Resync to """{"room-a":4}"""),
            link.calls,
        )
        assertEquals(listOf<Long?>(4, 5, 6), seen)
    }

    @Test
    fun `asks what it missed in a room the server put it in, without joining that room`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        val seen = mutableListOf<Long?>()
        realtime.on("room-a") { seen += it.version }
        with(link) { goes(RealtimeState.Online) }
        link.push(like(4))

        with(link) { goes(RealtimeState.Reconnecting) }
        link.answers[RealtimeMethod.Resync] = """[{"room":"room-a","reload":true}]"""
        with(link) { goes(RealtimeState.Online) }
        link.push(like(1))

        assertEquals(listOf(RealtimeMethod.Resync to """{"room-a":4}"""), link.calls)
        assertEquals(listOf<Long?>(4, 1), seen)
    }

    @Test
    fun `tells a room to load again when the server no longer has what it missed`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        val reloaded = mutableListOf<String>()
        realtime.onReload("room-a") { reloaded += "room-a" }
        with(link) { goes(RealtimeState.Online) }
        realtime.join("room-a")
        link.push(like(4))

        with(link) { goes(RealtimeState.Reconnecting) }
        link.answers[RealtimeMethod.Resync] = """[{"room":"room-a","reload":true}]"""
        with(link) { goes(RealtimeState.Online) }

        assertEquals(listOf("room-a"), reloaded)
    }

    @Test
    fun `does not join a room again after it was left`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        with(link) { goes(RealtimeState.Online) }
        realtime.join("room-a")
        realtime.leave("room-a")
        link.calls.clear()

        with(link) { goes(RealtimeState.Reconnecting) }
        with(link) { goes(RealtimeState.Online) }

        assertEquals(emptyList(), link.calls)
        assertEquals(emptyList(), realtime.rooms())
    }

    @Test
    fun `keeps one state the whole app reads`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        assertEquals(RealtimeState.Offline, realtime.state.value)

        with(link) { goes(RealtimeState.Online) }
        with(link) { goes(RealtimeState.Reconnecting) }

        assertEquals(RealtimeState.Reconnecting, realtime.state.value)
    }

    @Test
    fun `answers a command with the server reply - accepted, or refused with its problem`() = runTest {
        val realtime = Realtime(link, backgroundScope)
        with(link) { goes(RealtimeState.Online) }
        val seek = Envelope(topic = "room-a", event = "seek", payload = JsonPrimitive(12))

        link.answers[RealtimeMethod.Send] = """{"status":"accepted"}"""
        val accepted = realtime.send(seek)

        link.answers[RealtimeMethod.Send] = """{"status":"refused","problem":{"status":403,"title":"Not your room"}}"""
        val refused = realtime.send(seek)

        assertEquals(RealtimeMethod.Send to """{"topic":"room-a","event":"seek","payload":12}""", link.calls.first())
        assertEquals(RealtimeReply.Accepted(null), accepted)
        assertTrue(refused is RealtimeReply.Refused && refused.problem.title == "Not your room")
    }
}
