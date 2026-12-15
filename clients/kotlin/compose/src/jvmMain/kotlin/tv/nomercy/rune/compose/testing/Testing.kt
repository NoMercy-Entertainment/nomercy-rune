// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The v2 host queues coroutines, so a trigger lands a frame late; the tests of a kit read triggers at once.
@file:OptIn(ExperimentalTestApi::class)
@file:Suppress("DEPRECATION")

package tv.nomercy.rune.compose.testing

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Density
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.focus.FocusManager
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.runSkikoComposeUiTest
import java.util.Collections
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import tv.nomercy.rune.ClientOptions
import tv.nomercy.rune.Clock
import tv.nomercy.rune.Contract
import tv.nomercy.rune.RuneClient
import tv.nomercy.rune.Transport
import tv.nomercy.rune.TransportRequest
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.compose.PlainTranslate
import tv.nomercy.rune.compose.RunePage
import tv.nomercy.rune.compose.RuneProvider
import tv.nomercy.rune.compose.RuneRegistry
import tv.nomercy.rune.compose.RuneShare
import tv.nomercy.rune.compose.RuneTimerHandle
import tv.nomercy.rune.compose.RuneTimers
import tv.nomercy.rune.compose.RuneTranslate
import tv.nomercy.rune.createRuneClient

// A timer that runs when the test says so: `advance(ms)` moves the time of the layer.
public class FakeTimers : RuneTimers {
    private class Entry(val at: Long, val handler: () -> Unit)

    private val entries = mutableListOf<Entry>()
    private var now = 0L

    override fun set(ms: Long, handler: () -> Unit): RuneTimerHandle {
        val entry = Entry(now + ms, handler)

        synchronized(entries) { entries.add(entry) }

        return RuneTimerHandle { synchronized(entries) { entries.remove(entry) } }
    }

    public fun advance(ms: Long) {
        val due = synchronized(entries) {
            now += ms

            val ready = entries.filter { it.at <= now }.sortedBy { it.at }

            entries.removeAll(ready.toSet())

            ready
        }

        due.forEach { it.handler() }
    }
}

public fun fakeTimers(): FakeTimers = FakeTimers()

// What a test of a kit reads from the page it mounted.
public class RuneTestHost internal constructor(
    public val client: RuneClient,
    // The trigger of each navigate that a trigger ran, in order.
    public val triggers: MutableList<String>,
    // Every request that the page sent, in order.
    public val requests: List<TransportRequest>,
    public val timers: FakeTimers,
    private val clear: () -> Unit,
) {
    // Takes focus off the component that has it.
    public fun clearFocus() {
        clear()
    }
}

private object NoClock : Clock<Unit> {
    override fun setInterval(handler: () -> Unit, ms: Long) {}

    override fun clearInterval(handle: Unit) {}
}

// Mounts the page `answer` (the answer of `link`) with the registry given, runs the test on it, and checks nothing else.
@ExperimentalTestApi
public fun runRuneTest(
    answer: JsonElement,
    contract: Contract,
    registry: RuneRegistry,
    transport: Transport = { TransportResponse(404, JsonPrimitive("")) },
    timers: FakeTimers = fakeTimers(),
    translate: RuneTranslate = PlainTranslate,
    link: String = "/",
    setup: (RuneClient) -> Unit = {},
    // What a "share" action does in the test; the clipboard of the desktop when null.
    share: RuneShare? = null,
    // The window in pixels and its density: a kit measures a view as a phone or a TV draws it.
    windowWidth: Float = 1024f,
    windowHeight: Float = 4096f,
    density: Float = 1f,
    // What a kit puts around the page: its theme, its own composition locals.
    around: @Composable (page: @Composable () -> Unit) -> Unit = { page -> page() },
    block: ComposeUiTest.(RuneTestHost) -> Unit,
) {
    val requests = Collections.synchronizedList(mutableListOf<TransportRequest>())
    val triggers = Collections.synchronizedList(mutableListOf<String>())
    val client = createRuneClient(
        ClientOptions(
            transport = { request ->
                requests.add(request)

                if (request.method == "GET" && request.url == link) TransportResponse(200, answer) else transport(request)
            },
            contract = contract,
            clock = NoClock,
            scope = CoroutineScope(Dispatchers.Unconfined),
        ),
    )

    client.onNavigate { _, context ->
        (context["trigger"] as? JsonPrimitive)?.content?.let { triggers.add(it) }
    }

    setup(client)

    // The default window is tall enough for a long page: nothing is cut off, so a test can reach every component.
    runSkikoComposeUiTest(size = Size(windowWidth, windowHeight), density = Density(density)) {
        var focus: FocusManager? = null

        setContent {
            focus = LocalFocusManager.current

            Column {
                RuneProvider(client, registry, translate, timers, share) { around { RunePage(link) } }
            }
        }

        val host = RuneTestHost(client, triggers, requests, timers) { runOnUiThread { focus?.clearFocus(force = true) } }

        block(host)
    }
}
