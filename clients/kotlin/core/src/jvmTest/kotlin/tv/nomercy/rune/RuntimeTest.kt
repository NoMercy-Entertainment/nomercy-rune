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
import kotlin.test.assertIs
import kotlin.test.assertNotSame
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlin.test.assertTrue
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

// A test name cannot hold a dot or a colon on the JVM. The ability id of a test name has "_" for ".":
// the ability update.pageLoad is the word update_pageLoad (tools/check-abilities.mjs reads it so).

private const val CONTINUE = "shop.recent.before.json"
private const val DEPARTMENTS = "shop.departments.json"
private const val HERO = "shop.featured.json"
private const val LINK_CONTINUE = "/shop/recent"
private const val ONE_PRODUCT = "shop.recent.only.json"
private const val ONE_PRODUCT_TARGET = "/shop/recent?only=product%2F2"

private val contract = referenceContract()

private fun gardenFilter() = buildJsonObject { put("department", "garden") }

private fun pageOf(vararg files: String): JsonElement = buildJsonObject {
    put("key", JsonArray(listOf(JsonPrimitive("test"))))
    put("slots", JsonArray(files.map(::readAnswerFile)))
}

private fun findActions(node: JsonElement): List<ActionData> = when (node) {
    is JsonArray -> node.flatMap(::findActions)
    is JsonObject -> {
        val own = if (node["kind"].asString() != null && node["target"].asString() != null) {
            listOfNotNull(ActionData.fromJson(node))
        } else {
            emptyList()
        }

        own + node.values.flatMap(::findActions)
    }
    else -> emptyList()
}

// An action as a saved answer holds it, found by its target (and the id in its body).
private fun actionIn(file: String, target: String, id: String? = null): ActionData =
    findActions(readAnswerFile(file)).firstOrNull { action ->
        action.target == target && (id == null || action.body.toString().contains("\"$id\""))
    } ?: error("$file has no action for $target")

private fun findSlot(file: String): JsonElement =
    ((readAnswerFile(file) as JsonObject)["slots"] as JsonArray).first()

// What reading a saved slot answer gives: the content a reload of it must leave in the page.
private fun savedSlot(file: String): ReadSlot = readSlot(readAnswerFile(file), contract).value

private fun itemCount(component: ReadComponent?): Int = (component?.props?.get("items") as? JsonArray)?.size ?: 0

private class World(val server: FakeServer, val clock: FakeClock, val client: RuneClient) {
    fun slots(): List<ReadSlot> = client.store.snapshot.value.page?.slots.orEmpty()

    fun slotAt(link: String): ReadSlot = slots().firstOrNull { it.link == link } ?: error("no slot $link")

    fun problemKinds(): List<ProblemKind> = client.store.snapshot.value.problems.map { it.kind }
}

private fun TestScope.setup(page: JsonElement): World {
    val server = FakeServer()
    val clock = FakeClock()
    val client = createRuneClient(
        ClientOptions(transport = server.transport, contract = contract, clock = clock, scope = backgroundScope),
    )

    server.serveJson("GET", "/test", 200, page)

    return World(server, clock, client)
}

// A page made of saved slot answers.
private suspend fun TestScope.openPage(vararg files: String): World {
    val world = setup(pageOf(*files))

    world.client.open("/test")

    return world
}

// A page that is a saved page answer.
private suspend fun TestScope.openSaved(file: String): World {
    val world = setup(readAnswerFile(file))

    world.client.open("/test")

    return world
}

private fun changeOf(
    changed: List<String>? = null,
    updated: List<String>? = null,
    removed: List<Removed>? = null,
) = Change(changed = changed, updated = updated, removed = removed)

class RuntimeTest {
    @Test
    fun `update_pageLoad shown loads again the slots with a pageLoad rule and no other`() = runTest {
        val world = openPage(CONTINUE, HERO, DEPARTMENTS)

        world.server.serve("shop.recent.after.json", "shop.featured.json")
        world.client.shown()

        assertEquals(listOf("/test", LINK_CONTINUE, "/shop/featured"), world.server.urls())
        assertEquals(savedSlot("shop.recent.after.json").components, world.slotAt(LINK_CONTINUE).components)
    }

    @Test
    fun `update_interval the timer starts on open and runs on the passed-in clock and stops on close`() = runTest {
        val world = openPage("abilities.actions.json")

        world.server.serve("abilities.actions.json")

        assertEquals(1, world.clock.active())

        world.clock.advance(4999)
        runCurrent()

        assertEquals(listOf("/test"), world.server.urls())

        world.clock.advance(1)
        runCurrent()

        assertEquals(listOf("/test", "/abilities/actions"), world.server.urls())

        world.client.close()

        assertEquals(0, world.clock.active())

        world.clock.advance(20000)
        runCurrent()

        assertEquals(2, world.server.urls().size)
    }

    @Test
    fun `update_changed a change loads again the slots that listen to that data and no other`() = runTest {
        val world = openPage(CONTINUE, DEPARTMENTS)

        world.server.serve("shop.recent.after.json")

        world.client.applyChange(changeOf(changed = listOf("Nothing")))

        assertEquals(listOf("/test"), world.server.urls())

        world.client.applyChange(changeOf(changed = listOf("Viewed")))

        assertEquals(listOf("/test", LINK_CONTINUE), world.server.urls())
    }

    @Test
    fun `change_removed a thing leaves the slots with that data with no request`() = runTest {
        val world = openPage(CONTINUE, DEPARTMENTS)
        val remove = actionIn(CONTINUE, "/shop/viewed", "1")

        world.server.serve("shop.recent-remove.answer.json")
        world.client.onConfirm { _, _ -> true }

        val result = world.client.run(remove)
        val items = world.slotAt(LINK_CONTINUE).components[0].props["items"].toString()

        assertEquals("ok", result.status)
        assertEquals(listOf("/test", "/shop/viewed"), world.server.urls())
        assertFalse(items.contains("product/1"))
        assertTrue(items.contains("product/2"))
    }

    @Test
    fun `change_removed the last thing of a slot makes the slot load again one time`() = runTest {
        val world = openPage(CONTINUE)

        world.server.serve(
            "shop.recent-remove.answer.json",
            "shop.recent-remove.last.answer.json",
            "shop.recent.empty.json",
        )
        world.client.onConfirm { _, _ -> true }

        world.client.run(actionIn(CONTINUE, "/shop/viewed", "1"))
        world.client.run(actionIn(CONTINUE, "/shop/viewed", "2"))

        assertEquals(1, world.server.urls().count { it == LINK_CONTINUE })
        assertEquals(emptyList(), world.slotAt(LINK_CONTINUE).components)
    }

    @Test
    fun `change_removed a name in data leaves the slots that do not listen to it alone`() {
        val store = createPageStore(contract)

        store.setPage(pageOf(CONTINUE, DEPARTMENTS))

        val before = store.snapshot.value.page
        val result = store.applyChange(changeOf(removed = listOf(Removed(shows = "product/1", data = "Catalog"))))

        assertEquals(emptyList(), result.slotsToReload)
        assertSame(before, store.snapshot.value.page)
    }

    @Test
    fun `change_updated the component that shows the thing loads again and nothing else`() = runTest {
        val world = openPage(CONTINUE, DEPARTMENTS)
        val others = world.slotAt("/shop/departments")

        world.server.serve("shop.like.answer.json", ONE_PRODUCT)

        val result = world.client.run(actionIn(CONTINUE, "/products/2/like"))

        assertEquals("ok", result.status)
        assertEquals(listOf("/test", "/products/2/like", ONE_PRODUCT_TARGET), world.server.urls())
        assertEquals(
            savedSlot("shop.recent.after-like.json").components,
            world.slotAt(LINK_CONTINUE).components,
        )
        assertSame(others, world.slotAt("/shop/departments"))
    }

    @Test
    fun `change_updated a component without an address of its own loads its whole slot`() {
        val store = createPageStore(contract)
        val page = pageOf(CONTINUE).toString().replace("\"target\":\"/shop/recent?", "\"was\":\"")

        store.setPage(parseRune(page))

        assertEquals(
            ChangeResult(slotsToReload = listOf(LINK_CONTINUE)),
            store.applyChange(changeOf(updated = listOf("product/2"))),
        )
    }

    @Test
    fun `change_updated a change of many things in one slot asks that slot one time`() {
        val store = createPageStore(contract)
        val few = listOf("product/1", "product/2", "product/3", "product/4")

        store.setPage(readAnswerFile("shop.department.json"))

        assertEquals(few.size, store.applyChange(changeOf(updated = few)).componentsToReload.size)
        assertEquals(
            ChangeResult(slotsToReload = listOf("/departments/garden/Products")),
            store.applyChange(changeOf(updated = few + "product/5")),
        )
    }

    @Test
    fun `target a component the server no longer sends goes and the rest of its slot stays`() = runTest {
        val world = openPage(CONTINUE)

        world.server.serveJson("GET", ONE_PRODUCT_TARGET, 204, JsonNull)
        world.client.applyChange(changeOf(updated = listOf("product/2")))

        val left = world.slotAt(LINK_CONTINUE).components.toString()

        assertEquals(listOf("/test", ONE_PRODUCT_TARGET), world.server.urls())
        assertFalse(left.contains("product/2"))
        assertTrue(left.contains("product/1"))
    }

    @Test
    fun `target a slot that loses its last component this way loads again`() = runTest {
        val world = openPage(CONTINUE)

        world.server.serveJson("GET", ONE_PRODUCT_TARGET, 204, JsonNull)
        world.server.serve("shop.recent.empty.json")
        world.client.store.applyChange(changeOf(removed = listOf(Removed(shows = "product/1"))))
        world.client.applyChange(changeOf(updated = listOf("product/2")))

        assertEquals(listOf("/test", ONE_PRODUCT_TARGET, LINK_CONTINUE), world.server.urls())
        assertEquals(emptyList(), world.slotAt(LINK_CONTINUE).components)
    }

    @Test
    fun `target a failed load keeps the component and retry asks only that component`() = runTest {
        val world = openPage(CONTINUE)
        val kept = world.slotAt(LINK_CONTINUE)

        world.server.rejectAll("GET", ONE_PRODUCT_TARGET, "offline")
        world.server.serve(ONE_PRODUCT)
        world.client.applyChange(changeOf(updated = listOf("product/2")))

        val state = assertIs<LoadState.Failed>(world.client.store.snapshot.value.slots[LINK_CONTINUE])

        assertSame(kept, world.slotAt(LINK_CONTINUE))

        state.retry()
        runCurrent()

        assertEquals(listOf("/test", ONE_PRODUCT_TARGET, ONE_PRODUCT_TARGET), world.server.urls())
        assertEquals(LoadState.Ready, world.client.store.snapshot.value.slots[LINK_CONTINUE])
    }

    @Test
    fun `target an answer that comes after the slot was loaded again is dropped`() = runTest {
        val world = openPage(CONTINUE)
        val release = world.server.hold(ONE_PRODUCT)

        world.server.serve("shop.recent.after.json")

        val pending = launch { world.client.applyChange(changeOf(updated = listOf("product/2"))) }

        runCurrent()
        world.client.shown()
        release()
        pending.join()

        assertEquals(savedSlot("shop.recent.after.json").components, world.slotAt(LINK_CONTINUE).components)
    }

    @Test
    fun `target a slot that is still loading is asked again whole so no old answer lands last`() = runTest {
        val world = openPage(CONTINUE)
        val release = world.server.hold(CONTINUE)

        world.server.serve("shop.recent.after-like.json")

        val slow = launch { world.client.shown() }

        runCurrent()
        world.client.applyChange(changeOf(updated = listOf("product/2")))
        release()
        slow.join()

        assertEquals(listOf("/test", LINK_CONTINUE, LINK_CONTINUE), world.server.urls())
        assertEquals(savedSlot("shop.recent.after-like.json").components, world.slotAt(LINK_CONTINUE).components)
    }

    @Test
    fun `target a slot that was asked with a body asks its component with the same body`() = runTest {
        val world = openPage(CONTINUE)
        val productFilter = gardenFilter()
        val filtered = JsonObject((readAnswerFile(CONTINUE) as JsonObject) + ("body" to productFilter))

        world.server.serveJson("QUERY", LINK_CONTINUE, 200, filtered)
        world.server.serveJson("QUERY", ONE_PRODUCT_TARGET, 200, readAnswerFile(ONE_PRODUCT))
        world.client.run(ActionData(kind = "request", method = "QUERY", target = LINK_CONTINUE, body = productFilter))
        world.client.applyChange(changeOf(updated = listOf("product/2")))

        val asked = world.server.requests[2]

        assertEquals("QUERY", asked.method)
        assertEquals(ONE_PRODUCT_TARGET, asked.url)
        assertEquals<JsonElement?>(productFilter, asked.body)
    }

    @Test
    fun `change_changed a write that changed a kind of data loads again the slots that listen to it`() = runTest {
        val world = openSaved("shop.lists.new.json")
        val create = actionIn("shop.lists.new.json", "/lists")

        world.server.serve("shop.lists.create.answer.json")
        world.server.serveJson("GET", "/lists/new/Details", 200, findSlot("shop.lists.new.json"))

        val result = world.client.run(create)

        assertEquals("ok", result.status)
        assertEquals(listOf("/test", "/lists", "/lists/new/Details"), world.server.urls())
    }

    @Test
    fun `next a list asks its next address and adds the items and ends when there is no next`() = runTest {
        val world = openSaved("shop.department.json")
        val nextUrl = lockRow("shop.department.Products.next.json").url

        world.server.serve("shop.department.Products.next.json")

        val first = world.slots()[0].components[0]
        val second = savedSlot("shop.department.Products.next.json").components[0]

        assertEquals(JsonPrimitive(nextUrl), first.props["next"])

        world.client.loadNext(first)

        val joined = world.slots()[0].components[0]

        assertEquals(itemCount(first) + itemCount(second), itemCount(joined))
        assertNull(joined.props["next"])

        world.client.loadNext(joined)

        assertEquals(listOf("/test", nextUrl), world.server.urls())
    }

    @Test
    fun `next an answer that comes after the slot was loaded again is dropped`() = runTest {
        val world = openSaved("shop.department.json")
        val list = world.slots()[0].components[0]
        val release = world.server.hold("shop.department.Products.next.json")

        world.server.serveJson("GET", "/departments/garden/Products", 200, findSlot("shop.department.json"))

        val pending = async { world.client.loadNext(list) }

        runCurrent()
        world.client.applyChange(changeOf(changed = listOf("Catalog")))
        release()
        pending.await()

        assertEquals(itemCount(list), itemCount(world.slots()[0].components[0]))
    }

    private suspend fun TestScope.openWithNextPart(): World {
        val world = openSaved("shop.department.json")

        world.server.serve("shop.department.Products.next.json")
        world.client.loadNext(world.slots()[0].components[0])

        return world
    }

    @Test
    fun `next a live update of the list keeps the parts that were loaded`() = runTest {
        val world = openWithNextPart()
        val joined = world.slots()[0].components[0]

        world.server.serveJson("GET", "/departments/garden/Products", 200, findSlot("shop.department.json"))
        world.client.applyChange(changeOf(changed = listOf("Catalog")))

        assertEquals(joined, world.slots()[0].components[0])
    }

    @Test
    fun `next an answer to another question starts the list again`() = runTest {
        val world = openWithNextPart()
        val slot = findSlot("shop.department.json") as JsonObject
        val otherKey = JsonArray((slot["key"] as JsonArray) + JsonPrimitive("red"))

        world.server.serveJson("GET", "/departments/garden/Products", 200, JsonObject(slot + ("key" to otherKey)))
        world.client.applyChange(changeOf(changed = listOf("Catalog")))

        assertEquals(readSlot(slot, contract).value.components[0], world.slots()[0].components[0])
    }

    @Test
    fun `confirm the action runs only when the confirm handler says yes`() = runTest {
        val world = openPage(CONTINUE)
        val remove = actionIn(CONTINUE, "/shop/viewed", "1")
        val asked = mutableListOf<Text?>()

        world.server.serve("shop.recent-remove.answer.json")

        world.client.onConfirm { text, _ ->
            asked.add(text)

            false
        }

        assertEquals("canceled", world.client.run(remove).status)
        assertEquals(listOf("/test"), world.server.urls())
        assertEquals(listOf(remove.confirm), asked)

        world.client.onConfirm { _, _ -> true }

        assertEquals("ok", world.client.run(remove).status)
        assertEquals(listOf("/test", "/shop/viewed"), world.server.urls())
    }

    @Test
    fun `errors a wrong field comes back by its name and the change is not applied`() = runTest {
        val world = openSaved("shop.lists.new.json")
        val create = actionIn("shop.lists.new.json", "/lists")

        world.server.serve("shop.lists.create.empty-name.answer.json")

        val result = world.client.run(create)

        assertEquals("failed", result.status)
        assertEquals(listOf(ProblemError("Give the list a name", "#/name")), result.problem?.errors)
        assertEquals(listOf("/test", "/lists"), world.server.urls())
    }

    @Test
    fun `actions navigate and request and an app kind each run by the handler for their kind`() = runTest {
        val world = openPage(CONTINUE)
        val calls = mutableListOf<String>()
        val share = actionIn(CONTINUE, "/products/2")

        world.client.onNavigate { target, context -> calls.add("navigate $target ${JsonObject(context)}") }
        world.client.onAction("share") { action, _ -> calls.add("${action.kind} ${action.target}") }
        world.server.serve("shop.like.answer.json")

        val card = mapOf("from" to JsonPrimitive("card"))

        assertEquals("ok", world.client.run(ActionData(kind = "navigate", target = "/products/2"), card).status)
        assertEquals("ok", world.client.run(share).status)
        assertEquals("ok", world.client.run(actionIn(CONTINUE, "/products/2/like")).status)
        assertEquals(listOf("navigate /products/2 {\"from\":\"card\"}", "share /products/2"), calls)
        assertEquals("POST", world.server.requests[1].method)
        assertEquals(buildJsonObject { put("value", true) }, world.server.requests[1].body)
    }

    @Test
    fun `actions a QUERY request to a slot of the page loads that slot again with the body`() = runTest {
        val world = openPage(CONTINUE, DEPARTMENTS)
        val productFilter = gardenFilter()
        val filtered = JsonObject((readAnswerFile(CONTINUE) as JsonObject) + ("body" to productFilter))

        world.server.serveJson("QUERY", LINK_CONTINUE, 200, filtered)

        val choose = ActionData(kind = "request", method = "QUERY", target = LINK_CONTINUE, body = productFilter)

        assertEquals("ok", world.client.run(choose).status)
        assertEquals("QUERY", world.server.requests[1].method)
        assertEquals(productFilter, world.server.requests[1].body)
        assertEquals(productFilter, world.client.store.snapshot.value.page?.slots?.first()?.body)

        // A second choice keeps the first: the slot is asked with what it was asked with, and the new value over it.
        val color = buildJsonObject { put("color", "green") }

        world.client.run(ActionData(kind = "request", method = "QUERY", target = LINK_CONTINUE), mapOf("values" to color))

        assertEquals(JsonObject(productFilter + color), world.server.requests[2].body)
        assertEquals(listOf("/test", LINK_CONTINUE, LINK_CONTINUE), world.server.urls())
    }

    @Test
    fun `shows a change finds a component by the thing it shows`() {
        val store = createPageStore(contract)

        store.setPage(pageOf(CONTINUE, DEPARTMENTS))

        fun continueSlot() = store.snapshot.value.page?.slots?.firstOrNull { it.link == LINK_CONTINUE }.toString()

        assertEquals(
            ChangeResult(componentsToReload = listOf(ComponentAddress(LINK_CONTINUE, ONE_PRODUCT_TARGET))),
            store.applyChange(changeOf(updated = listOf("product/2"))),
        )
        assertEquals(ChangeResult(), store.applyChange(changeOf(updated = listOf("product/0"))))

        store.applyChange(changeOf(removed = listOf(Removed(shows = "product/1", data = "Catalog"))))
        assertTrue(continueSlot().contains("product/1"))

        store.applyChange(changeOf(removed = listOf(Removed(shows = "product/1"))))
        assertFalse(continueSlot().contains("product/1"))
    }
}

class SubmitValuesTest {
    private val send = ActionData(kind = "request", method = "POST", target = "/lists")

    private class Sent(val result: RunResult, val sent: TransportRequest?)

    private suspend fun TestScope.submit(action: ActionData, context: ActionContext): Sent {
        val world = openPage(CONTINUE)

        world.server.serveJson("POST", "/lists", 200, parseRune("""{"status":"ok"}"""))

        val result = world.client.run(action, context)

        return Sent(result, world.server.requests.getOrNull(1))
    }

    @Test
    fun `values an action with no body sends the values as the body`() = runTest {
        val values = buildJsonObject {
            put("name", "Road trip")
            put("count", 3)
        }
        val (result, sent) = submit(send, mapOf("values" to values)).let { it.result to it.sent }

        assertEquals("ok", result.status)
        assertEquals(values, sent?.body)
    }

    @Test
    fun `values an action with an object body gets the values laid over it by name`() = runTest {
        val body = buildJsonObject {
            put("name", "Old")
            put("kind", "wishlist")
        }
        val values = buildJsonObject {
            put("name", "Road trip")
            put("extra", true)
        }
        val sent = submit(send.copy(body = body), mapOf("values" to values)).sent

        assertEquals(
            buildJsonObject {
                put("name", "Road trip")
                put("kind", "wishlist")
                put("extra", true)
            },
            sent?.body,
        )
    }

    @Test
    fun `values without values the body of the action goes as it is`() = runTest {
        val body = buildJsonObject { put("kind", "wishlist") }
        val sent = submit(send.copy(body = body), emptyMap()).sent

        assertEquals(body, sent?.body)
    }

    @Test
    fun `values a navigate action ignores them and no request goes and the handler does not get them`() = runTest {
        val world = openPage(CONTINUE)
        val contexts = mutableListOf<String>()

        world.client.onNavigate { _, context -> contexts.add(JsonObject(context).toString()) }

        val result = world.client.run(
            ActionData(kind = "navigate", target = "/products/2"),
            mapOf("values" to buildJsonObject { put("name", "x") }, "trigger" to JsonPrimitive("submit")),
        )

        assertEquals("ok", result.status)
        assertEquals(listOf("/test"), world.server.urls())
        assertEquals(listOf("{\"trigger\":\"submit\"}"), contexts)
    }
}

class FailureModelTest {
    @Test
    fun `failure (a) a transport that rejects fails the slot and keeps the content and retry recovers it`() = runTest {
        val world = openPage(CONTINUE)
        val kept = world.slotAt(LINK_CONTINUE)

        world.server.rejectAll("GET", LINK_CONTINUE, "offline")
        world.server.serve("shop.recent.after.json")
        world.client.shown()

        val state = world.client.store.snapshot.value.slots[LINK_CONTINUE]

        assertIs<LoadState.Failed>(state)
        assertSame(kept, world.slotAt(LINK_CONTINUE))

        state.retry()
        runCurrent()

        assertEquals(LoadState.Ready, world.client.store.snapshot.value.slots[LINK_CONTINUE])
        assertEquals(0, world.clock.active())
    }

    @Test
    fun `failure (a) a status of 500 or more fails the slot and a failed page keeps its old content`() = runTest {
        val world = openPage(CONTINUE)

        world.server.serveJson("GET", LINK_CONTINUE, 503, parseRune("""{"status":"error"}"""))
        world.client.shown()

        assertIs<LoadState.Failed>(world.client.store.snapshot.value.slots[LINK_CONTINUE])

        world.server.serveJson("GET", "/test", 500, parseRune("""{"status":"error"}"""))
        world.client.open("/test")

        val snapshot = world.client.store.snapshot.value

        assertIs<LoadState.Failed>(snapshot.state)
        assertEquals(1, snapshot.page?.slots?.size)
    }

    @Test
    fun `failure (a) another page that fails does not show the content of the page before`() = runTest {
        val world = openPage(CONTINUE)

        world.server.serveJson("GET", "/gone", 404, parseRune("""{"status":"error"}"""))
        world.client.open("/gone")

        val snapshot = world.client.store.snapshot.value

        assertIs<LoadState.Failed>(snapshot.state)
        assertEquals(null, snapshot.page)
    }

    @Test
    fun `a page the server no longer has does not stay on screen`() = runTest {
        val world = openPage(CONTINUE)

        world.server.serveJson("GET", "/test", 404, parseRune("""{"status":"error"}"""))
        world.client.open("/test")

        assertIs<LoadState.Failed>(world.client.store.snapshot.value.state)
        assertEquals(null, world.client.store.snapshot.value.page)
    }

    @Test
    fun `a page never shows the one before while its answer is on its way`() = runTest {
        val world = openPage(CONTINUE)

        world.server.serveJson("GET", "/gone", 404, parseRune("""{"status":"error"}"""))
        val opening = launch(start = CoroutineStart.UNDISPATCHED) { world.client.open("/gone") }

        assertEquals(null, world.client.store.snapshot.value.page)

        opening.join()
    }

    @Test
    fun `failure (a) nothing throws out of an interval when the transport rejects`() = runTest {
        val world = openPage("abilities.actions.json")

        world.server.rejectAll("GET", "/abilities/actions", "offline")
        world.server.requests.clear()
        world.clock.advance(5000)
        runCurrent()

        assertEquals(listOf("/abilities/actions"), world.server.urls())
        assertIs<LoadState.Failed>(world.client.store.snapshot.value.slots["/abilities/actions"])
    }

    @Test
    fun `failure (b) a slower earlier answer that comes after a later one is dropped`() = runTest {
        val world = openPage(CONTINUE)
        val release = world.server.hold(CONTINUE)

        world.server.serve("shop.recent.after.json")

        val slow = async { world.client.shown() }
        val fast = async { world.client.shown() }

        runCurrent()
        fast.await()
        release()
        slow.await()

        assertEquals(savedSlot("shop.recent.after.json").components, world.slotAt(LINK_CONTINUE).components)
    }

    @Test
    fun `failure (c) an action kind with no handler gives the problem unknownAction and does not throw`() = runTest {
        val world = openPage(CONTINUE)
        val result = world.client.run(ActionData(kind = "share", target = "/products/2"))

        assertEquals("unhandled", result.status)
        assertTrue(ProblemKind.UnknownAction in world.problemKinds())
    }

    @Test
    fun `failure (d) a confirm with no confirm handler does not run the action and gives noConfirmHandler`() = runTest {
        val world = openPage(CONTINUE)
        val result = world.client.run(actionIn(CONTINUE, "/shop/viewed", "1"))

        assertEquals("unhandled", result.status)
        assertEquals(listOf("/test"), world.server.urls())
        assertTrue(ProblemKind.NoConfirmHandler in world.problemKinds())
    }

    @Test
    fun `failure (e) close while a load is pending drops the answer`() = runTest {
        val world = openPage(CONTINUE)
        val kept = world.slotAt(LINK_CONTINUE)
        val release = world.server.hold("shop.recent.after.json")
        val pending = async { world.client.shown() }

        runCurrent()
        world.client.close()
        release()
        pending.await()

        assertSame(kept, world.slotAt(LINK_CONTINUE))
        assertEquals(LoadState.Ready, world.client.store.snapshot.value.slots[LINK_CONTINUE])

        val second = setup(pageOf(CONTINUE))
        val releasePage = second.server.hold("shop.json")
        val opening = async { second.client.open("/shop") }

        runCurrent()
        second.client.close()
        releasePage()
        opening.await()

        assertNull(second.client.store.snapshot.value.page)
    }

    @Test
    fun `failure (f) a write answer with errors changes nothing and a change is applied once`() = runTest {
        val world = openSaved("shop.lists.new.json")
        val create = actionIn("shop.lists.new.json", "/lists")

        world.server.serveJson(
            "POST",
            "/lists",
            422,
            parseRune("""{"status":422,"errors":[{"detail":"Give the list a name","pointer":"#/name"}],"change":{"changed":["ShoppingList"]}}"""),
        )
        world.server.serveJson("GET", "/lists/new/Details", 200, findSlot("shop.lists.new.json"))

        val failed = world.client.run(create)

        assertEquals(listOf(ProblemError("Give the list a name", "#/name")), failed.problem?.errors)
        assertEquals(listOf("/test", "/lists"), world.server.urls())

        world.server.serveJson(
            "POST",
            "/lists",
            200,
            parseRune("""{"status":"ok","change":{"changed":["ShoppingList"]}}"""),
        )
        world.client.run(create)

        assertEquals(1, world.server.urls().count { it == "/lists/new/Details" })
    }

    @Test
    fun `a 204 for a slot leaves that slot on the page, empty, and the rest of the page stays`() = runTest {
        val world = openPage(CONTINUE, HERO)
        val hero = world.slotAt("/shop/featured")

        world.server.serveJson("GET", LINK_CONTINUE, 204, JsonNull)
        world.client.applyChange(changeOf(changed = listOf("Viewed")))

        assertEquals(LoadState.Ready, world.client.store.snapshot.value.slots[LINK_CONTINUE])
        assertEquals(emptyList(), world.slotAt(LINK_CONTINUE).components)
        assertEquals(LoadState.Ready, world.client.store.snapshot.value.slots["/shop/featured"])
        assertSame(hero, world.slotAt("/shop/featured"))
    }
}

class RuntimePiecesTest {
    @Test
    fun `the header Rune-Device is sent in the form the saved answers were asked with`() = runTest {
        assertEquals(lockRow("shop.tv.json").client, deviceHeader(Device(screen = "tv", input = "dpad")))
        assertEquals(
            "screen=tv; input=dpad; abilities=print,share",
            deviceHeader(Device("tv", "dpad", listOf("print", "share"))),
        )

        val server = FakeServer()
        val client = createRuneClient(
            ClientOptions(
                transport = server.transport,
                contract = contract,
                clock = FakeClock(),
                scope = backgroundScope,
                device = Device(screen = "tv", input = "dpad"),
            ),
        )

        server.serveJson("GET", "/test", 200, pageOf(CONTINUE))
        client.open("/test")

        assertEquals("screen=tv; input=dpad", server.requests[0].headers["Rune-Device"])
    }

    @Test
    fun `fetchTransport joins the base address and sends the body as JSON and reads the answer`() = runTest {
        val seen = mutableListOf<String>()

        val fetch: FetchFunction = { url, init ->
            seen.add("${init.method} $url ${init.body ?: "-"} ${init.headers["Rune-Device"] ?: "-"}")

            FetchResponse(200) { """{"status":"ok","n":1.5}""" }
        }

        val transport = fetchTransport(fetch, "https://rune.test/api/v1")
        val answer = transport(
            TransportRequest(
                method = "POST",
                url = "/products/2/like",
                body = buildJsonObject { put("value", true) },
                headers = mapOf("Rune-Device" to "screen=tv"),
            ),
        )

        assertEquals(listOf("POST https://rune.test/api/v1/products/2/like {\"value\":true} screen=tv"), seen)
        assertEquals(200, answer.status)
        assertEquals(JsonPrimitive("ok"), (answer.json as JsonObject)["status"])
    }

    @Test
    fun `a snapshot is new after every change and an unsubscribed listener hears no more`() = runTest {
        val store = createPageStore(contract)
        val heard = mutableListOf<Int>()
        val empty = store.snapshot.value
        val listener = backgroundScope.launch {
            store.snapshot.collect { heard.add(it.page?.slots?.size ?: -1) }
        }

        runCurrent()
        store.setPage(pageOf(CONTINUE, DEPARTMENTS))
        runCurrent()
        listener.cancel()
        store.setPage(pageOf(CONTINUE))
        runCurrent()

        assertEquals(listOf(-1, 2), heard)
        assertNotSame(empty, store.snapshot.value)
        assertNull(empty.page)
    }
}
