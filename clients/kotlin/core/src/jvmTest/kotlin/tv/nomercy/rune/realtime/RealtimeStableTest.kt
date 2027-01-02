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
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

internal class RealtimeStableTest {
    private val known = MutableStateFlow(false)
    private val state = MutableStateFlow(RealtimeState.Offline)
    private val grace = RealtimeTimings.NOTICE_GRACE_MS
    private val notices = mutableListOf<Boolean>()

    private fun TestScope.observe() {
        liveNotice(known, state).onEach { notices += it }.launchIn(backgroundScope)
        runCurrent()
    }

    @Test
    fun fixedWaitsThenDoublingWithCeiling() {
        assertEquals(5_000L, grace)
        assertEquals(2_000L, RealtimeTimings.HANDOVER_WINDOW_MS)
        assertEquals(
            listOf(0L, 2_000L, 10_000L, 30_000L, 5_000L, 10_000L, 20_000L, 40_000L, 60_000L, 60_000L),
            (1..10).map(RealtimeTimings::reconnectDelayMs),
        )
    }

    @Test
    fun graceStartsAtFrameAndSurvivesChangesBetweenDownStates() = runTest {
        observe()
        advanceTimeBy(grace * 2)
        assertEquals(listOf(false), notices)
        known.value = true
        advanceTimeBy(grace - 1)
        state.value = RealtimeState.Reconnecting
        advanceTimeBy(1)
        assertEquals(listOf(false), notices)
        runCurrent()
        assertEquals(listOf(false, true), notices)
        state.value = RealtimeState.Online
        runCurrent()
        assertEquals(listOf(false, true, false), notices)
    }

    @Test
    fun shortDropsStayQuiet() = runTest {
        known.value = true
        state.value = RealtimeState.Online
        observe()
        state.value = RealtimeState.Offline
        advanceTimeBy(grace - 1)
        state.value = RealtimeState.Online
        advanceTimeBy(grace)
        assertEquals(listOf(false, false), notices)
    }

    @Test
    fun onlyReturnsAfterFirstConnectionCount() = runTest {
        val online = RealtimeState.Online
        val down = RealtimeState.Offline
        val retry = RealtimeState.Reconnecting
        val changes = flowOf(down, online, online, retry, online, down, retry, online, online)
        assertEquals(listOf(Unit, Unit), changes.reconnects().toList())
    }
}
