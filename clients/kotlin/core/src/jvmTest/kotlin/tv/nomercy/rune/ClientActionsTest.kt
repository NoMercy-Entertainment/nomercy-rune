// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

// The three actions a client runs by itself: share, menu and play.

private const val PREVIEW_ID = "preview"
private const val CATALOG_PROVIDER = "catalog"
private const val PRODUCT_KEY = "product/2"
private val previewMenuJson = """
    {"kind":"menu","target":"","items":[
        {"id":"$PREVIEW_ID","action":{"kind":"play","target":"","sources":[
            {"provider":"$CATALOG_PROVIDER","key":"$PRODUCT_KEY"}
        ]}}
    ]}
""".trimIndent()

private val contract = referenceContract()

private val share = ActionData(kind = "share", target = "https://example.com/item/1")
private val play = ActionData(
    kind = "play",
    target = "",
    sources = listOf(MediaSource(provider = CATALOG_PROVIDER, key = PRODUCT_KEY)),
)
private val navigate = ActionData(kind = "navigate", target = "/item/1")
private val removeList = ActionData(kind = "request", method = "DELETE", target = "/lists/1", thenOpen = "/lists")
private val menu = ActionData(
    kind = "menu",
    target = "",
    items = listOf(UiAction(id = "share", action = share), UiAction(id = PREVIEW_ID, action = play)),
)

private fun TestScope.setup(page: JsonElement, server: FakeServer = FakeServer()): RuneClient {
    server.serveJson("GET", "/test", 200, page)

    return createRuneClient(
        ClientOptions(transport = server.transport, contract = contract, clock = FakeClock(), scope = backgroundScope),
    )
}

private fun emptyPage(): JsonElement = buildJsonObject {
    put("key", JsonArray(listOf(kotlinx.serialization.json.JsonPrimitive("test"))))
    put("slots", JsonArray(emptyList()))
}

class ClientActionsTest {
    @Test
    fun `the wire reads a menu with its items and a play with its sources`() {
        val read = ActionData.fromJson(parseRune(previewMenuJson))

        assertEquals(CATALOG_PROVIDER, read?.items?.first()?.action?.sources?.first()?.provider)
        assertEquals(PRODUCT_KEY, read?.items?.first()?.action?.sources?.first()?.key)
    }

    @Test
    fun `a page that has a share, a menu and a play action reads without a problem`() = runTest {
        val tile = (readAnswerFile("shop.featured.json") as JsonObject)
        val text = tile.toString().replace(
            "\"actions\":[",
            """"actions":[{"id":"share","action":{"kind":"share","target":"https://example.com/item/1"}},""" +
                """{"id":"more","action":$previewMenuJson},""",
        )
        val client = setup(
            buildJsonObject {
                put("key", JsonArray(listOf(kotlinx.serialization.json.JsonPrimitive("test"))))
                put("slots", JsonArray(listOf(parseRune(text))))
            },
        )

        client.open("/test")

        assertEquals(1, client.store.snapshot.value.page?.slots?.size)
        assertEquals(emptyList(), client.store.snapshot.value.problems)
    }

    @Test
    fun `run a play action reaches the handler of its kind with its sources`() = runTest {
        val client = setup(emptyPage())
        val seen = mutableListOf<String>()

        client.onAction("play") { action, _ -> seen.add(action.sources.orEmpty().joinToString { it.provider + ":" + it.key }) }

        assertEquals("ok", client.run(play).status)
        assertEquals(listOf("$CATALOG_PROVIDER:$PRODUCT_KEY"), seen)
    }

    @Test
    fun `run a write opens its next page when it worked, and stays when it failed`() = runTest {
        val opened = listOf(200, 404).map { answer ->
            val server = FakeServer()
            val client = setup(emptyPage(), server)
            val pages = mutableListOf<Pair<String, ActionContext>>()

            server.serveJson("DELETE", "/lists/1", answer, buildJsonObject { put("status", "ok") })
            client.onNavigate { target, context -> pages.add(target to context) }
            client.run(removeList)

            pages.toList()
        }

        assertEquals(listOf(listOf("/lists" to mapOf("replace" to JsonPrimitive(true))), emptyList()), opened)
    }

    // The thing is gone: its page would ask for itself again and report that it cannot be found.
    @Test
    fun `a change heard during such a write loads the page's slot only when the write failed`() = runTest {
        val slot = parseRune("""{"key":["test","items"],"link":"/test/items","update":[{"when":"changed","data":"Lists"}],"components":[]}""")
        val page = parseRune("""{"key":["test"],"slots":[$slot]}""")
        val asked = listOf(200, 404).map { answer ->
            val server = FakeServer()
            val client = setup(page, server)

            server.serveJson("DELETE", "/lists/1", answer, buildJsonObject { put("status", "ok") })
            server.serveJson("GET", "/test/items", 200, slot)
            client.onNavigate { _, _ -> }
            client.open("/test")

            val running = launch(start = CoroutineStart.UNDISPATCHED) { client.run(removeList) }

            client.applyChange(Change(changed = listOf("Lists")))
            running.join()

            server.urls().count { it == "/test/items" }
        }

        assertEquals(listOf(0, 1), asked)
    }

    @Test
    fun `canRun play with no handler is false, with a handler it is true`() = runTest {
        val client = setup(emptyPage())

        assertFalse(client.canRun(play))

        client.onAction("play") { _, _ -> }

        assertTrue(client.canRun(play))
    }

    @Test
    fun `canRun share with no handler is false, request and navigate are always true`() = runTest {
        val client = setup(emptyPage())

        assertFalse(client.canRun(share))
        assertTrue(client.canRun(navigate))
        assertTrue(client.canRun(ActionData(kind = "request", target = "/like", method = "POST")))
    }

    @Test
    fun `hasAction tells a registered handler from none`() = runTest {
        val client = setup(emptyPage())

        assertFalse(client.hasAction("menu"))

        client.onAction("menu") { _, _ -> }

        assertTrue(client.hasAction("menu"))
    }

    @Test
    fun `canRun a menu is true while one item can run, and false when none can`() = runTest {
        val client = setup(emptyPage())

        assertFalse(client.canRun(menu))

        client.onAction("share") { _, _ -> }

        assertTrue(client.canRun(menu))
    }
}
