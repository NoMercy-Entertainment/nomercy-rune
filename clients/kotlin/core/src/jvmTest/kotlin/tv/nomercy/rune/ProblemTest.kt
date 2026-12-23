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
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// Every error is RFC 9457 problem details: the twin of clients/web/core/test/problem.test.ts, on the same saved answers.
// A test name cannot hold a dot on the JVM: the ability problem.errors.pointer is the word problem_errors_pointer.

private const val EMPTY_NAME = "shop.lists.create.empty-name.answer.json"
private const val CONFLICT = "host.conflict.json"
private const val VALIDATION = "host.validation.json"
private const val NOT_A_PROBLEM = "host.not-a-problem.json"

private fun saved(file: String): JsonObject = readAnswerFile(file) as JsonObject

private val WRITE = ActionData(kind = "request", target = "/lists", method = "POST")

private fun TestScope.setup(): Pair<FakeServer, RuneClient> {
    val server = FakeServer()
    val client = createRuneClient(
        ClientOptions(transport = server.transport, contract = referenceContract(), clock = FakeClock(), scope = backgroundScope),
    )

    return server to client
}

class ProblemTest {
    @Test
    fun `problem_type a type is kept as sent and an absent type is about blank`() {
        assertEquals(saved(CONFLICT)["type"].asString(), readProblem(readAnswerFile(CONFLICT), 409).type)
        assertNull(saved(EMPTY_NAME)["type"])
        assertEquals("about:blank", readProblem(readAnswerFile(EMPTY_NAME), 422).type)
    }

    @Test
    fun `problem_title the title is the text of the server`() {
        assertEquals(saved(CONFLICT)["title"].asString(), readProblem(readAnswerFile(CONFLICT), 409).title)
        assertEquals("the server answered 418", readProblem(parseRune("""{"detail":"only a detail"}"""), 418).title)
    }

    @Test
    fun `problem_detail the detail is the text of the server and a detail that is no string is ignored`() {
        assertEquals("The list was not created", readProblem(readAnswerFile(EMPTY_NAME), 422).detail)
        assertNull(readProblem(parseRune("""{"detail":7}"""), 422).detail)
    }

    @Test
    fun `problem_instance the instance is kept`() {
        assertEquals(saved(EMPTY_NAME)["instance"].asString(), readProblem(readAnswerFile(EMPTY_NAME), 422).instance)
    }

    @Test
    fun `problem_status the HTTP status is the status and a status member of another type is ignored`() {
        assertEquals(422, readProblem(readAnswerFile(EMPTY_NAME), 422).status)

        val other = readProblem(parseRune("""{"status":"error","title":"x"}"""), 500)

        assertEquals(500, other.status)
        assertEquals("x", other.title)
    }

    @Test
    fun `problem_traceId the trace id is kept so a view can show it to support`() {
        val trace = saved(CONFLICT)["traceId"].asString()

        assertTrue(!trace.isNullOrEmpty())
        assertEquals(trace, readProblem(readAnswerFile(CONFLICT), 409).traceId)
    }

    @Test
    fun `problem_errors_pointer the list form gives a detail and a pointer and the field of a pointer is its name`() {
        val problem = readProblem(readAnswerFile(EMPTY_NAME), 422)

        assertEquals(listOf(ProblemError("Give the list a name", "#/name")), problem.errors)
        assertEquals(mapOf("name" to Text.Plain("Give the list a name")), fieldErrors(problem))
        assertEquals(
            mapOf("a/b" to Text.Plain("x")),
            fieldErrors(readProblem(parseRune("""{"errors":[{"detail":"x","pointer":"#/a~1b"}]}"""), 422)),
        )
        assertEquals(
            emptyMap(),
            fieldErrors(readProblem(parseRune("""{"errors":[{"detail":"x","pointer":"#/profile/color"}]}"""), 422)),
        )
    }

    @Test
    fun `problem_errors_object the object form of a host framework gives the same field errors`() {
        val problem = readProblem(readAnswerFile(VALIDATION), 400)

        assertEquals(listOf(ProblemError("Give the list a name", "#/name")), problem.errors)
        assertEquals(fieldErrors(readProblem(readAnswerFile(EMPTY_NAME), 422)), fieldErrors(problem))
    }

    @Test
    fun `problem_extension an unknown extension is ignored and the known members are still read`() = runTest {
        val (server, client) = setup()

        assertEquals("list/7", saved(CONFLICT)["conflictsWith"].asString())
        assertEquals(saved(CONFLICT)["title"].asString(), readProblem(readAnswerFile(CONFLICT), 409).title)

        server.serve(CONFLICT)

        val result = client.run(WRITE.copy(target = "/host/conflict"))

        assertEquals("failed", result.status)
        assertEquals(saved(CONFLICT)["title"].asString(), result.problem?.title)
        assertTrue(client.store.snapshot.value.problems.isEmpty())
    }

    @Test
    fun `problem_unreadable a failed answer that is no problem details gives a problem from the status alone and never throws`() = runTest {
        val fromStatus = ProblemDetails(status = 502, title = "the server answered 502", type = "about:blank", errors = emptyList())

        assertEquals(fromStatus, readProblem(readAnswerFile(NOT_A_PROBLEM), 502))
        assertEquals(fromStatus, readProblem(JsonPrimitive("<html><body>Bad Gateway</body></html>"), 502))
        assertEquals(fromStatus, readProblem(JsonNull, 502))
        assertEquals(fromStatus, readProblem(parseRune("[1,2]"), 502))

        val html: FetchFunction = { _, _ -> FetchResponse(502) { "<html><body>Bad Gateway</body></html>" } }
        val response = fetchTransport(html, "https://server.test")(TransportRequest("GET", "/x", null, emptyMap()))

        assertEquals(fromStatus, readProblem(response.json, 502))
    }
}

class ProblemClientTest {
    @Test
    fun `a failed page marks the page failed with the title and the detail and the trace id and keeps retry`() = runTest {
        val (server, client) = setup()

        server.serveJson("GET", "/test", 409, readAnswerFile(CONFLICT))
        client.open("/test")

        val state = client.store.snapshot.value.state

        assertIs<LoadState.Failed>(state)
        assertEquals(saved(CONFLICT)["title"].asString(), state.message)
        assertEquals(saved(CONFLICT)["detail"].asString(), state.detail)
        assertEquals(saved(CONFLICT)["traceId"].asString(), state.traceId)
        assertEquals(409, state.httpStatus)
    }

    @Test
    fun `a failed slot is marked the same way for a 4xx and for a 5xx`() = runTest {
        val (server, client) = setup()
        val page = parseRune("""{"key":["t"],"slots":[{"key":["t","a"],"link":"/a","update":[{"when":"pageLoad"}],"components":[]}]}""")

        server.serveJson("GET", "/test", 200, page)
        client.open("/test")
        server.serveJson("GET", "/a", 503, parseRune("""{"title":"Down for a moment","detail":"Try again soon","traceId":"trace-1"}"""))
        client.shown()

        val state = client.store.snapshot.value.slots["/a"]

        assertIs<LoadState.Failed>(state)
        assertEquals("Down for a moment", state.message)
        assertEquals("Try again soon", state.detail)
        assertEquals("trace-1", state.traceId)
        assertEquals(503, state.httpStatus)
    }

    @Test
    fun `a failed write gives status failed and the problem with the errors of the fields`() = runTest {
        val (server, client) = setup()

        server.serve(EMPTY_NAME)

        val result = client.run(WRITE)

        assertEquals("failed", result.status)
        assertEquals(422, result.problem?.status)
        assertEquals(listOf(ProblemError("Give the list a name", "#/name")), result.problem?.errors)
    }

    @Test
    fun `a status of 500 or more is read like a 4xx and a network failure has its own message and no problem`() = runTest {
        val (server, client) = setup()

        server.serveJson("POST", "/lists", 503, JsonPrimitive("<html>Service Unavailable</html>") as JsonElement)

        val down = client.run(WRITE)

        assertEquals(503, down.problem?.status)
        assertEquals("the server answered 503", down.problem?.title)

        server.rejectAll("PUT", "/lists", "offline")

        val offline = client.run(ActionData(kind = "request", target = "/lists", method = "PUT"))

        assertEquals("failed", offline.status)
        assertNull(offline.problem)
        assertEquals(Text.Plain("offline"), offline.message)
    }
}
