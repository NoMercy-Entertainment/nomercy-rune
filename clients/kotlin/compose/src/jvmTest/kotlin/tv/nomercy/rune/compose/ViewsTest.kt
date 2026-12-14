// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.IntSize
import java.util.Collections
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertSame
import kotlin.test.assertTrue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import tv.nomercy.rune.ClientOptions
import tv.nomercy.rune.Clock
import tv.nomercy.rune.ProblemKind
import tv.nomercy.rune.ReadComponent
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.createRuneClient
import tv.nomercy.rune.compose.testing.runRuneTest

@OptIn(ExperimentalTestApi::class)
@Suppress("DEPRECATION")
class ViewsTest {
    @Test
    fun `id_ the id of a component is the id of its node`() = mountPage(pageOf(Slots.accessibility)) {
        node("/abilities/accessibility#TestTile:item/1").assertExists()
    }

    @Test
    fun `the test host draws at the window size and density given, inside what the kit puts around the page`() {
        val registry = RuneRegistry()
        var seen = 0f
        var window = IntSize.Zero

        registry.register("TestTile", TestTile)
        registry.register("TestGroup", TestGroup)
        registry.register("TestInput", TestInput)

        runRuneTest(
            answer = pageOf(Slots.accessibility),
            contract = contract,
            registry = registry,
            windowWidth = 1920f,
            windowHeight = 1080f,
            density = 2f,
            around = { page ->
                seen = LocalDensity.current.density
                window = LocalWindowInfo.current.containerSize
                page()
            },
        ) {
            node("/abilities/accessibility#TestTile:item/1").assertExists()
            assertEquals(2f, seen)
            // 1920 pixels at density 2: the page is 960 dp wide, as a TV draws it.
            assertEquals(IntSize(1920, 1080), window)
        }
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

    @Test
    fun `a page opens again when the app gives the provider another client`() = runComposeUiTest {
        val asked = Collections.synchronizedList(mutableListOf<String>())
        val still = object : Clock<Unit> {
            override fun setInterval(handler: () -> Unit, ms: Long) {}

            override fun clearInterval(handle: Unit) {}
        }
        val clientOf = { name: String ->
            createRuneClient(ClientOptions({ request -> asked.add("$name ${request.url}"); TransportResponse(200, pageOf()) }, contract, still, CoroutineScope(Dispatchers.Unconfined)))
        }
        var client by mutableStateOf(clientOf("first"))

        setContent { RuneProvider(client, RuneRegistry(), translate) { RunePage("/home") } }
        waitUntil(5_000) { "first /home" in asked }

        client = clientOf("second")
        waitUntil(5_000) { "second /home" in asked }
    }

    @Test
    fun `an app arranges the slots of a page itself, as web places a letter index beside the page`() = runComposeUiTest {
        val still = object : Clock<Unit> {
            override fun setInterval(handler: () -> Unit, ms: Long) {}

            override fun clearInterval(handle: Unit) {}
        }
        val client = createRuneClient(ClientOptions({ TransportResponse(200, pageOf(Slots.accessibility)) }, contract, still, CoroutineScope(Dispatchers.Unconfined)))

        setContent { RuneProvider(client, RuneRegistry(), translate) { RunePage("/home", arrange = { slots -> BasicText("arranged ${slots.size}") }) } }
        waitUntil(5_000) { client.store.snapshot.value.page != null }
        onNodeWithText("arranged 1").assertExists()
    }

    @Test
    fun `a component drawn again with the same props reads its abilities from them once`() = runComposeUiTest {
        val read = Collections.synchronizedList(mutableListOf<String>())
        val props = JsonObject(HeardProps(mapOf("id" to JsonPrimitive("/t#one"), "a11y" to json("""{"label":"One"}""")), read))
        val still = object : Clock<Unit> {
            override fun setInterval(handler: () -> Unit, ms: Long) {}

            override fun clearInterval(handle: Unit) {}
        }
        val client = createRuneClient(ClientOptions({ TransportResponse(200, pageOf()) }, contract, still, CoroutineScope(Dispatchers.Unconfined)))
        var draws by mutableStateOf(0)
        val registry = RuneRegistry()

        registry.register("TestTile") { given -> BasicText("drawn $draws", rememberAbilities(given).modifier) }
        setContent { RuneProvider(client, registry, translate) { RuneNode(ReadComponent.Known("TestTile", props, true)) } }
        waitForIdle()

        val first = read.size

        assertTrue(first > 0, "the first drawing reads the props")
        draws++
        waitForIdle()
        onNodeWithText("drawn 1").assertExists()
        assertEquals(first, read.size, "the second drawing read ${read.drop(first)}")
    }
}

// The props of a component that note each name read from them.
private class HeardProps(private val inner: Map<String, JsonElement>, private val read: MutableList<String>) : Map<String, JsonElement> by inner {
    override fun get(key: String): JsonElement? {
        read.add(key)

        return inner[key]
    }

    override fun equals(other: Any?): Boolean = other is Map<*, *> && other.keys == keys

    override fun hashCode(): Int = keys.hashCode()
}
