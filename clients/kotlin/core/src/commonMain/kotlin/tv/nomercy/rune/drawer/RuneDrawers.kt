// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.drawer

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import tv.nomercy.rune.RuneClient

private const val OPEN_DRAWER = "openDrawer"
private const val CLOSE_DRAWER = "closeDrawer"

public class RuneDrawers {
    private val current = MutableStateFlow<String?>(null)
    public val open: StateFlow<String?> = current.asStateFlow()

    public fun open(id: String): Unit {
        current.value = id
    }

    public fun close(id: String): Unit {
        current.compareAndSet(id, null)
    }

    public fun register(client: RuneClient): Unit {
        client.onAction(OPEN_DRAWER) { action, _ -> open(action.target) }
        client.onAction(CLOSE_DRAWER) { action, _ -> close(action.target) }
    }
}
