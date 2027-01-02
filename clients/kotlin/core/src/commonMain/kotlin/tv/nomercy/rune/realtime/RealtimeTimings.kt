// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.realtime

public object RealtimeTimings {
    public const val NOTICE_GRACE_MS: Long = 5_000L
    public const val HANDOVER_WINDOW_MS: Long = 2_000L

    private const val RESTART_DELAY_MS = 5_000L
    private const val RESTART_DELAY_MAX_MS = 60_000L
    private const val MAX_DOUBLINGS = 12
    private val reconnectDelays = listOf(0L, 2_000L, 10_000L, 30_000L)

    public fun reconnectDelayMs(attempt: Int): Long {
        reconnectDelays.getOrNull(attempt - 1)?.let { return it }
        val doublings = (attempt - reconnectDelays.size - 1).coerceIn(0, MAX_DOUBLINGS)
        return (RESTART_DELAY_MS shl doublings).coerceAtMost(RESTART_DELAY_MAX_MS)
    }
}
