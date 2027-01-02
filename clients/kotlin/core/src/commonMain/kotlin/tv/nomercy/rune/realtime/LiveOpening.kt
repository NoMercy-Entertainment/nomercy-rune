// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.realtime

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

public class LiveOpening(
    private val scope: CoroutineScope,
    private val start: (String) -> Unit,
    private val repoint: (String) -> Unit,
    private val stop: suspend () -> Unit,
) {
    private val lock = Mutex()
    private var current: String? = null
    private var address = ""
    private var opening: Job? = null

    public fun serve(server: String, base: String, frameKnown: Flow<Boolean>): Unit {
        scope.launch(start = CoroutineStart.UNDISPATCHED) {
            lock.withLock {
                if (server == current) updateAddress(base) else switchServer(server, base, frameKnown)
            }
        }
    }

    private fun updateAddress(base: String) {
        if (base != address) repoint(base)
        address = base
    }

    private fun switchServer(server: String, base: String, frameKnown: Flow<Boolean>) {
        val switching = current != null
        current = server
        address = base
        opening?.cancel()
        opening = scope.launch {
            if (switching) stop()
            frameKnown.first { it }
            lock.withLock {
                ensureActive()
                start(address)
            }
        }
    }
}
