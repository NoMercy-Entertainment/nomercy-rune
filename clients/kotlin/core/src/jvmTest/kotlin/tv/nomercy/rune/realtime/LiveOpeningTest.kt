// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.realtime

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

internal class LiveOpeningTest {
    private val calls = mutableListOf<String>()
    private val known = MutableStateFlow(false)
    private val address = "https://one.example.com"
    private val other = "https://two.example.com"
    private val server = "first"

    private fun TestScope.opening() = LiveOpening(
        backgroundScope,
        start = { calls += "start $it" },
        repoint = { calls += "repoint $it" },
        stop = { calls += "stop" },
    )

    @Test
    fun oneStartAfterFrameThenOnlyRepoint() = runTest {
        val live = opening()
        live.serve(server, address, known)
        runCurrent()
        assertEquals(emptyList(), calls)
        known.value = true
        runCurrent()
        live.serve(server, address, known)
        live.serve(server, other, known)
        runCurrent()
        assertEquals(listOf("start $address", "repoint $other"), calls)
    }

    @Test
    fun switchStopsAndWaitsForItsOwnFrameAtLatestAddress() = runTest {
        val live = opening()
        live.serve(server, address, MutableStateFlow(true))
        runCurrent()
        live.serve("second", address, known)
        runCurrent()
        assertEquals(listOf("start $address", "stop"), calls)
        live.serve("second", other, known)
        known.value = true
        runCurrent()
        assertEquals(listOf("start $address", "stop", "repoint $other", "start $other"), calls)
    }
}
