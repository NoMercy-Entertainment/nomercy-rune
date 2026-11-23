// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.test.runComposeUiTest
import kotlin.test.Test
import kotlin.test.assertFailsWith
import kotlin.test.assertSame
import kotlin.test.assertTrue
import tv.nomercy.rune.ProblemKind

@Suppress("DEPRECATION")
class ViewsTest {
    @Test
    fun `id_ the id of a component is the id of its node`() = mountPage(pageOf(Slots.accessibility)) {
        node("/abilities/accessibility#TestTile:item/1").assertExists()
    }

    @Test
    fun `a registry resolves a view by its wire name and gives the fallback for a name that is not registered`() {
        val registry = RuneRegistry()
        val view: RuneView = { }

        registry.register("Known", view)

        assertTrue(registry.has("Known"))
        assertSame(view, registry.resolve("Known"))
        assertSame(registry.fallbackView(), registry.resolve("Nope"))

        registry.fallback(view)
        assertSame(view, registry.resolve("Nope"))
    }

    @Test
    fun `rune gives a clear error outside the provider`() = runComposeUiTest {
        val failure = assertFailsWith<IllegalStateException> { setContent { rune() } }

        assertTrue("RuneProvider" in failure.message.orEmpty(), failure.message)
    }

    @Test
    fun `a component that is unknown is drawn with the fallback and reported`() {
        val answer = json("""{"key":["t"],"slots":[{"key":["t"],"link":"/t","components":[{"component":"NoSuchView","props":{"id":"/t#one"}}]}]}""")

        mountPage(answer) { page ->
            waitUntil(5_000) { page.client.store.snapshot.value.problems.any { it.kind == ProblemKind.UnknownComponent } }
        }
    }
}
