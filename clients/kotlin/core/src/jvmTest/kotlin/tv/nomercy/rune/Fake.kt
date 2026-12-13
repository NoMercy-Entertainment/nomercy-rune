// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import java.io.File
import kotlinx.coroutines.CompletableDeferred
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull

// What the server would answer: the saved files, found by the method and address in the lock file.
private const val API = "/api/v1"

class LockRow(
    val status: Int,
    val method: String,
    val url: String,
    // The Rune-Device header the saved answer was asked with. Empty: none.
    val client: String,
)

private val lock: Map<String, LockRow> =
    File(ANSWERS.parentFile, "reference.lock.tsv").readLines()
        .drop(1)
        .filter { it.isNotEmpty() }
        .associate { line ->
            val cells = line.split('\t')

            cells[0] to LockRow(
                // A row of a file that was never asked (the contract) has "-": the web test reads it as NaN.
                status = cells[1].toIntOrNull() ?: 0,
                method = cells[2],
                url = cells[3].removePrefix(API),
                client = cells.getOrElse(4) { "" },
            )
        }

fun lockRow(file: String): LockRow = lock[file] ?: error("$file is not in the lock file")

private class Route(
    val method: String,
    val url: String,
    val status: Int,
    val json: JsonElement,
    val gate: CompletableDeferred<Unit>? = null,
    val rejects: String? = null,
)

class FakeServer {
    private val routes = mutableListOf<Route>()
    private val served = mutableMapOf<String, Int>()
    val requests = mutableListOf<TransportRequest>()

    val transport: Transport = { request -> answer(request) }

    private suspend fun answer(request: TransportRequest): TransportResponse {
        requests.add(request)

        val key = "${request.method} ${request.url}"
        val matching = routes.filter { "${it.method} ${it.url}" == key }
        val turn = served[key] ?: 0
        val route = matching.getOrNull(minOf(turn, matching.size - 1))

        served[key] = turn + 1

        if (route == null) return TransportResponse(404, parseRune("""{"status":"error"}"""))

        route.gate?.await()

        if (route.rejects != null) throw IllegalStateException(route.rejects)

        return TransportResponse(route.status, route.json)
    }

    // Answers with a saved file, at the method and address the lock file gives it. Several files at one
    // address are answered in turn; the last one stays.
    fun serve(vararg files: String) {
        for (file in files) {
            val row = lockRow(file)

            routes.add(Route(row.method, row.url, row.status, readAnswerFile(file)))
        }
    }

    // An answer that is not a saved file.
    fun serveJson(method: String, url: String, status: Int, json: JsonElement) {
        routes.add(Route(method, url, status, json))
    }

    // The next answer of this address waits until the returned function is called.
    fun hold(file: String): () -> Unit {
        val row = lockRow(file)
        val gate = CompletableDeferred<Unit>()

        routes.add(Route(row.method, row.url, row.status, readAnswerFile(file), gate))

        return { gate.complete(Unit) }
    }

    fun rejectAll(method: String, url: String, message: String) {
        routes.add(Route(method, url, 0, JsonNull, rejects = message))
    }

    fun urls(): List<String> = requests.map { it.url }
}

class FakeClock : Clock<Int> {
    private class Timer(val handler: () -> Unit, val ms: Long, var due: Long)

    private val timers = mutableMapOf<Int, Timer>()
    private var now = 0L
    private var nextHandle = 1

    override fun setInterval(handler: () -> Unit, ms: Long): Int {
        val handle = nextHandle

        nextHandle += 1
        timers[handle] = Timer(handler, ms, now + ms)

        return handle
    }

    override fun clearInterval(handle: Int) {
        timers.remove(handle)
    }

    // Moves time on by hand and runs every timer that falls due.
    fun advance(ms: Long) {
        val end = now + ms

        while (true) {
            val first = timers.values.filter { it.due <= end }.minByOrNull { it.due } ?: break

            now = first.due
            first.due += first.ms
            first.handler()
        }

        now = end
    }

    fun active(): Int = timers.size
}
