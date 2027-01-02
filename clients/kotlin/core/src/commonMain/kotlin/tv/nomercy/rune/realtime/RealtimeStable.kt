// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.realtime

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.transformLatest

private fun Flow<RealtimeState>.online(): Flow<Boolean> =
    map { it == RealtimeState.Online }.distinctUntilChanged()

public fun Flow<RealtimeState>.reconnects(): Flow<Unit> = flow {
    var seenOnline = false
    online().collect { connected ->
        if (connected && seenOnline) emit(Unit)
        if (connected) seenOnline = true
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
public fun liveNotice(
    frameKnown: Flow<Boolean>,
    state: Flow<RealtimeState>,
    graceMs: Long = RealtimeTimings.NOTICE_GRACE_MS,
): Flow<Boolean> = frameKnown.distinctUntilChanged().transformLatest { known ->
    if (known) emitAll(graceNotice(state, graceMs)) else emit(false)
}

@OptIn(ExperimentalCoroutinesApi::class)
private fun graceNotice(state: Flow<RealtimeState>, graceMs: Long): Flow<Boolean> =
    state.online().transformLatest { online ->
        if (!online) delay(graceMs)
        emit(!online)
    }
