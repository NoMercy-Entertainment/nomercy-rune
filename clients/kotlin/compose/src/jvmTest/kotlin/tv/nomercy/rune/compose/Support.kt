// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.onNodeWithTag
import java.io.File
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import tv.nomercy.rune.Contract
import tv.nomercy.rune.RuneClient
import tv.nomercy.rune.Text
import tv.nomercy.rune.TransportRequest
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.compose.testing.FakeTimers
import tv.nomercy.rune.compose.testing.RuneTestHost
import tv.nomercy.rune.compose.testing.fakeTimers
import tv.nomercy.rune.compose.testing.runRuneTest
import tv.nomercy.rune.parseRune
import tv.nomercy.rune.readContract

// Gradle gives the folder of the saved answers (see compose/build.gradle.kts).
val ANSWERS: File = File(System.getProperty("rune.answers") ?: error("the system property rune.answers is not set"))

fun readAnswerFile(name: String): JsonElement = parseRune(File(ANSWERS, name).readText())

val contract: Contract = readContract(readAnswerFile("rune-contract.json"))

object Slots {
    val interactions: JsonElement = readAnswerFile("abilities.interactions.json")
    val accessibility: JsonElement = readAnswerFile("abilities.accessibility.json")
    val fields: JsonElement = readAnswerFile("abilities.fields.json")
    val focus: JsonElement = readAnswerFile("abilities.focus.json")
    val actions: JsonElement = readAnswerFile("abilities.actions.json")
}

val emptyNameAnswer: JsonElement = readAnswerFile("shop.lists.create.empty-name.answer.json")

// The same answer with new props on the component that has this id.
fun withProps(node: JsonElement, id: String, change: Map<String, JsonElement>): JsonElement = when (node) {
    is JsonArray -> JsonArray(node.map { withProps(it, id, change) })

    is JsonObject -> {
        val copy = JsonObject(node.mapValues { withProps(it.value, id, change) })
        val props = copy["props"] as? JsonObject

        if (copy["component"] != null && props != null && (props["id"] as? JsonPrimitive)?.content == id) {
            JsonObject(copy + ("props" to JsonObject(props + change)))
        } else {
            copy
        }
    }

    else -> node
}

// The slot with only its first components: the rest is closed.
fun firstComponents(slot: JsonElement, count: Int): JsonElement {
    val components = (slot as JsonObject)["components"] as JsonArray

    return JsonObject(slot + ("components" to JsonArray(components.take(count))))
}

// A page answer that holds the slots given.
fun pageOf(vararg parts: JsonElement): JsonElement = buildJsonObject {
    put("key", JsonArray(listOf(JsonPrimitive("test"))))
    put("slots", JsonArray(parts.toList()))
}

fun json(text: String): JsonElement = parseRune(text)

fun jsonObject(text: String): JsonObject = parseRune(text) as JsonObject

class Route(val status: Int, val json: JsonElement, val gate: kotlinx.coroutines.CompletableDeferred<Unit>? = null)

val ok = Route(200, json("""{"status":"ok"}"""))

class Page(val host: RuneTestHost) {
    val client: RuneClient get() = host.client
    val timers: FakeTimers get() = host.timers
    val triggers: MutableList<String> get() = host.triggers
    val requests: List<TransportRequest> get() = host.requests

    fun sent(method: String, url: String): List<TransportRequest> =
        requests.filter { it.method == method && it.url == url }
}

val translate: (Text) -> String = {
    when (it) {
        is Text.Plain -> it.value
        is Text.Keyed -> "t:${it.key}"
    }
}

// Mounts a page of the answer given, with the three plain views, and runs the test on it.
fun mountPage(
    answer: JsonElement,
    routes: Map<String, Route> = emptyMap(),
    timers: FakeTimers = fakeTimers(),
    prepare: (RuneClient) -> Unit = {},
    share: RuneShare? = null,
    block: ComposeUiTest.(Page) -> Unit,
) {
    val registry = RuneRegistry()

    registry.register("TestTile", TestTile)
    registry.register("TestGroup", TestGroup)
    registry.register("TestInput", TestInput)

    runRuneTest(
        answer = answer,
        contract = contract,
        registry = registry,
        transport = { request ->
            val route = routes["${request.method} ${request.url}"]

            route?.gate?.await()

            if (route == null) TransportResponse(404, json("""{"status":"error"}""")) else TransportResponse(route.status, route.json)
        },
        timers = timers,
        translate = translate,
        setup = prepare,
        share = share,
    ) { host ->
        block(Page(host))
    }
}

fun ComposeUiTest.node(id: String): SemanticsNodeInteraction = onNodeWithTag(id, useUnmergedTree = true)

// The test host takes a description first and a Long for the time: this keeps the short call of the tests.
fun ComposeUiTest.waitUntil(timeoutMillis: Int, condition: () -> Boolean) {
    waitUntil(null, timeoutMillis.toLong(), condition)
}

fun ComposeUiTest.waitForTrigger(page: Page, trigger: String) {
    waitUntil(5_000) { trigger in page.triggers }
}
