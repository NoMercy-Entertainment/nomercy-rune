// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.foundation.clickable
import androidx.compose.foundation.text.BasicText
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.performClick
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.TransportRequest
import tv.nomercy.rune.TransportResponse
import tv.nomercy.rune.compose.testing.fakeTimers
import tv.nomercy.rune.compose.testing.runRuneTest
import tv.nomercy.rune.parseRune
import tv.nomercy.rune.readContract

private const val ACTIONS = "/api/v1/pages/dashboard/devices/actions"
private const val ROW = "device_00000000-0000-4000-8000-000000000001"

// The page of the fixture the web tests read too.
private val TABLE_PAGE: JsonElement = parseRune(File(ANSWERS, "../fixtures/dashboard.table-action.json").readText())

// The contract of the test server, with the data table of the kit added: the page of the fixture uses it.
private val TABLE_CONTRACT = run {
    val base = readAnswerFile("rune-contract.json") as JsonObject
    val components = base["components"] as JsonObject
    val table = jsonObject(
        """{"fields":{"id":{"type":"string"},"columns":{"type":"any"},"rows":{"type":"any"},"rowActions":{"type":"any"},"on":{"type":"map<ActionData>"}}}""",
    )

    readContract(JsonObject(base + ("components" to JsonObject(components + ("NMDataTable" to table)))))
}

// A table with no look: a press on a button emits the events a kit table emits.
private val Table: RuneView = {
    BasicText("remove", Modifier.semantics { testTag = "remove" }.clickable { emit("action", jsonObject("""{"rowId":"$ROW","action":"remove-one"}""")) })
    BasicText("move", Modifier.semantics { testTag = "move" }.clickable { emit("action", jsonObject("""{"rowId":"$ROW","action":"move","value":"2"}""")) })
    BasicText("sort", Modifier.semantics { testTag = "sort" }.clickable { emit("sort", jsonObject("""{"key":"name"}""")) })
}

private fun mountTable(block: ComposeUiTest.(() -> List<TransportRequest>) -> Unit) {
    val registry = RuneRegistry()

    registry.register("NMDataTable", Table)

    runRuneTest(
        answer = pageOf(TABLE_PAGE),
        contract = TABLE_CONTRACT,
        registry = registry,
        transport = { TransportResponse(200, json("""{"status":"ok"}""")) },
        timers = fakeTimers(),
        translate = translate,
    ) { host ->
        // The page's own read is not an event of the table.
        block { host.requests.toList().filter { it.method == "POST" } }
    }
}

class EventsTest {
    @Test
    fun `on_action_ the event runs the request and sends its payload as the body`() = mountTable { writes ->
        waitUntil(5_000) { onAllNodesWithTagCount("remove") > 0 }
        node("remove").performClick()
        waitUntil(5_000) { writes().isNotEmpty() }

        assertEquals(listOf("POST $ACTIONS"), writes().map { "${it.method} ${it.url}" })
        assertEquals(jsonObject("""{"rowId":"$ROW","action":"remove-one"}"""), writes().single().body)
    }

    @Test
    fun `on_action_ the value of the payload reaches the body`() = mountTable { writes ->
        waitUntil(5_000) { onAllNodesWithTagCount("move") > 0 }
        node("move").performClick()
        waitUntil(5_000) { writes().isNotEmpty() }

        assertEquals(jsonObject("""{"rowId":"$ROW","action":"move","value":"2"}"""), writes().single().body)
    }

    @Test
    fun `an event with no key in the on map does nothing`() = mountTable { writes ->
        waitUntil(5_000) { onAllNodesWithTagCount("sort") > 0 }
        node("sort").performClick()
        waitForIdle()

        assertTrue(writes().isEmpty())
    }
}

private fun ComposeUiTest.onAllNodesWithTagCount(tag: String): Int =
    onAllNodes(androidx.compose.ui.test.hasTestTag(tag), useUnmergedTree = true).fetchSemanticsNodes().size
