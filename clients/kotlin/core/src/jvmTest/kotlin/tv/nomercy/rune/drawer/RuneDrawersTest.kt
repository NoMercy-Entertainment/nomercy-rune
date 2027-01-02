// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.drawer

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import tv.nomercy.rune.ActionData
import tv.nomercy.rune.ClientOptions
import tv.nomercy.rune.FakeClock
import tv.nomercy.rune.FakeServer
import tv.nomercy.rune.createRuneClient
import tv.nomercy.rune.referenceContract

internal class RuneDrawersTest {
    @Test
    fun actionsReplaceOneDrawerAndOnlyItsOwnCloseShutsIt() = runTest {
        val client = createRuneClient(ClientOptions(FakeServer().transport, referenceContract(), FakeClock(), this))
        val drawers = RuneDrawers()
        drawers.register(client)
        val first = "/orders#details"
        val second = "/orders#summary"
        client.run(ActionData(kind = "openDrawer", target = first))
        assertEquals(first, drawers.open.value)
        client.run(ActionData(kind = "openDrawer", target = second))
        client.run(ActionData(kind = "closeDrawer", target = first))
        assertEquals(second, drawers.open.value)
        client.run(ActionData(kind = "closeDrawer", target = second))
        assertNull(drawers.open.value)
    }
}
