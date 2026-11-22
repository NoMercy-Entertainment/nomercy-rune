// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject

public data class TransportRequest(
    val method: String,
    // Relative to the server's base address: the transport joins them.
    val url: String,
    val body: JsonElement?,
    val headers: Map<String, String>,
)

public data class TransportResponse(val status: Int, val json: JsonElement)

public typealias Transport = suspend (TransportRequest) -> TransportResponse

// The time comes in from the caller: this package starts no timer of its own.
public interface Clock<Handle> {
    public fun setInterval(handler: () -> Unit, ms: Long): Handle

    public fun clearInterval(handle: Handle)
}

public data class Device(val screen: String, val input: String, val abilities: List<String>? = null)

public class FetchResponse(public val status: Int, public val text: suspend () -> String)

public class FetchInit(public val method: String, public val headers: Map<String, String>, public val body: String? = null)

public typealias FetchFunction = suspend (String, FetchInit) -> FetchResponse

public typealias ActionContext = Map<String, JsonElement>

public typealias NavigateHandler = (String, ActionContext) -> Unit

public typealias ActionHandler = suspend (ActionData, ActionContext) -> Unit

public typealias ConfirmHandler = suspend (Text, ActionData) -> Boolean

public data class RunResult(
    // The server's status ("ok", "error"), or "failed", "canceled" or "unhandled" when no answer was used.
    val status: String,
    val message: Text? = null,
    // A text for each wrong field, by field name.
    val errors: Map<String, Text>? = null,
)

public class ClientOptions<Handle>(
    public val transport: Transport,
    public val contract: Contract,
    public val clock: Clock<Handle>,
    // Where the client starts its own loads (a timer, a retry). Use one single-thread dispatcher for it.
    public val scope: CoroutineScope,
    public val device: Device? = null,
)

// The form the server reads: "screen=tv; input=dpad; abilities=hdr,picture_in_picture".
public fun deviceHeader(device: Device): String {
    val fields = mutableListOf("screen=${device.screen}", "input=${device.input}")

    if (!device.abilities.isNullOrEmpty()) fields.add("abilities=${device.abilities.joinToString(",")}")

    return fields.joinToString("; ")
}

public fun fetchTransport(fetchFunction: FetchFunction, baseUrl: String): Transport = { request ->
    val body = request.body
    val headers = if (body == null) request.headers else request.headers + ("content-type" to "application/json")
    val response = fetchFunction("$baseUrl${request.url}", FetchInit(request.method, headers, body?.toString()))
    val text = response.text()

    TransportResponse(response.status, if (text == "") JsonNull else parseRune(text))
}

private sealed interface Reply {
    class Answer(val status: Int, val json: JsonElement) : Reply

    class Failure(val message: String) : Reply
}

private class Ticket(val epoch: Int, val address: String, val seq: Int)

private fun isSuccess(status: Int): Boolean = status in 200..299

// The body a request sends: the body of the action, with the values of a form laid over it by name.
private fun bodyOf(action: ActionData, values: JsonElement?): JsonElement? {
    val own = action.body

    if (values !is JsonObject) return own
    if (own == null) return values

    return if (own is JsonObject) JsonObject(own + values) else own
}

// Starts and stops the timers of the open page, for whatever handle type the clock has.
internal class Timers<Handle>(private val clock: Clock<Handle>) {
    private val handles = mutableListOf<Handle>()

    fun every(ms: Long, handler: () -> Unit) {
        handles.add(clock.setInterval(handler, ms))
    }

    fun stop() {
        for (handle in handles) clock.clearInterval(handle)

        handles.clear()
    }
}

public fun <Handle> createRuneClient(options: ClientOptions<Handle>): RuneClient =
    RuneClient(options.transport, options.contract, Timers(options.clock), options.scope, options.device)

// One client owns one page. Its callers and its scope run on one dispatcher: it holds no lock.
public class RuneClient internal constructor(
    private val transport: Transport,
    private val contract: Contract,
    private val timers: Timers<*>,
    private val scope: CoroutineScope,
    device: Device?,
) {
    public val store: PageStore = createPageStore(contract)

    private val headers: Map<String, String> =
        if (device == null) emptyMap() else mapOf("Rune-Device" to deviceHeader(device))

    // A new open or a close ends every load that is still on its way: its answer is dropped.
    private var epoch = 0
    private val sequence = mutableMapOf<String, Int>()
    private val pendingNext = mutableSetOf<String>()
    private var navigate: NavigateHandler? = null
    private var confirm: ConfirmHandler? = null
    private val handlers = mutableMapOf<String, ActionHandler>()

    private fun begin(address: String): Ticket {
        val seq = (sequence[address] ?: 0) + 1

        sequence[address] = seq

        return Ticket(epoch, address, seq)
    }

    // Only the newest load of an address, started in the current epoch, may land.
    private fun isCurrent(ticket: Ticket): Boolean = ticket.epoch == epoch && sequence[ticket.address] == ticket.seq

    private suspend fun send(method: String, url: String, body: JsonElement? = null): Reply = try {
        val response = transport(TransportRequest(method, url, body, headers))

        if (response.status >= SERVER_ERROR) {
            Reply.Failure("the server answered ${response.status}")
        } else {
            Reply.Answer(response.status, response.json)
        }
    } catch (error: CancellationException) {
        throw error
    } catch (error: Exception) {
        Reply.Failure(error.message ?: "the request failed")
    }

    private fun failure(outcome: Reply): String? = when {
        outcome is Reply.Failure -> outcome.message
        outcome is Reply.Answer && !isSuccess(outcome.status) -> "the server answered ${outcome.status}"
        else -> null
    }

    private fun slotOf(link: String): ReadSlot? = store.snapshot.value.page?.slots?.firstOrNull { it.link == link }

    private suspend fun loadSlot(link: String) {
        val body = slotOf(link)?.body
        val ticket = begin(link)
        val retry = { scope.launch { loadSlot(link) }; Unit }

        // A slot that was asked with a body is asked again with the QUERY verb.
        val outcome = send(if (body == null) "GET" else "QUERY", link, body)

        if (!isCurrent(ticket)) return

        val problem = failure(outcome)

        if (problem != null || outcome !is Reply.Answer) {
            store.markSlotFailed(link, problem ?: "the request failed", retry)

            return
        }

        try {
            store.replaceSlot(outcome.json)
        } catch (error: RuneReadError) {
            store.markSlotFailed(link, error.message.orEmpty(), retry)
        }
    }

    private suspend fun reloadAll(links: List<String>) {
        coroutineScope {
            links.map { link -> async { loadSlot(link) } }.awaitAll()
        }
    }

    private fun startIntervals() {
        for (slot in store.snapshot.value.page?.slots.orEmpty()) {
            for (rule in slot.update.orEmpty()) {
                val ms = rule.intervalMs

                if (rule.`when` != "interval" || ms == null || ms <= 0) continue

                timers.every(ms) { scope.launch { loadSlot(slot.link) } }
            }
        }
    }

    public suspend fun open(link: String) {
        epoch += 1
        timers.stop()

        val ticket = begin(link)
        val retry = { scope.launch { open(link) }; Unit }
        val outcome = send("GET", link)

        if (!isCurrent(ticket)) return

        val problem = failure(outcome)

        if (problem != null || outcome !is Reply.Answer) {
            store.markPageFailed(problem ?: "the request failed", retry)

            return
        }

        try {
            store.setPage(outcome.json)
        } catch (error: RuneReadError) {
            store.markPageFailed(error.message.orEmpty(), retry)

            return
        }

        startIntervals()
    }

    public suspend fun shown() {
        val slots = store.snapshot.value.page?.slots.orEmpty()

        reloadAll(slots.filter { slot -> slot.update?.any { it.`when` == "pageLoad" } == true }.map { it.link })
    }

    public fun close() {
        epoch += 1
        timers.stop()
    }

    // A change that did not come from run: from a socket, for example.
    public suspend fun applyChange(change: Change) {
        reloadAll(store.applyChange(change).slotsToReload)
    }

    private suspend fun sendRequest(action: ActionData, values: JsonElement?): RunResult {
        val outcome = send(action.method ?: "GET", action.target, bodyOf(action, values))

        if (outcome !is Reply.Answer) return RunResult("failed", Text.Plain((outcome as Reply.Failure).message))

        val answer = try {
            readWriteAnswer(outcome.json, contract)
        } catch (error: RuneReadError) {
            return RunResult("failed", Text.Plain(error.message.orEmpty()))
        }

        for (problem in answer.problems) {
            store.addProblem(problem.copy(path = "${action.target}:${problem.path}"))
        }

        val written = answer.value
        val result = RunResult(written.status, written.message, written.errors)

        // A write with wrong fields did not happen: its change is not applied.
        if (!written.errors.isNullOrEmpty()) return result

        written.change?.let { applyChange(it) }

        return result
    }

    public suspend fun run(action: ActionData, given: ActionContext = emptyMap()): RunResult {
        val values = given["values"]
        val context = given - "values"
        val confirmText = action.confirm

        if (confirmText != null) {
            val ask = confirm

            if (ask == null) {
                store.addProblem(
                    Problem(
                        ProblemKind.NoConfirmHandler,
                        action.target,
                        "the action '${action.kind}' asks for a confirm and no confirm handler is set",
                    ),
                )

                return RunResult("unhandled")
            }

            if (!ask(confirmText, action)) return RunResult("canceled")
        }

        if (action.kind == "request") return sendRequest(action, values)

        val go = navigate

        if (action.kind == "navigate" && go != null) {
            go(action.target, context)

            return RunResult("ok")
        }

        val handler = handlers[action.kind]

        if (handler == null) {
            store.addProblem(
                Problem(ProblemKind.UnknownAction, action.target, "no handler for the action kind '${action.kind}'"),
            )

            return RunResult("unhandled")
        }

        handler(action, given)

        return RunResult("ok")
    }

    public suspend fun loadNext(component: ReadComponent) {
        val next = component.props["next"].asString()
        val id = component.props["id"].asString()

        if (next == null || id == null || id in pendingNext) return

        val link = store.slotLinkOf(id) ?: return

        // A slot that is loaded again while this runs makes this answer old: it would add the first part twice.
        val slotSeq = sequence[link]
        val ticket = begin(next)
        val retry = { scope.launch { loadNext(component) }; Unit }

        pendingNext.add(id)

        val outcome = send("GET", next)

        pendingNext.remove(id)

        if (!isCurrent(ticket) || sequence[link] != slotSeq) return

        val problem = failure(outcome)

        if (problem != null || outcome !is Reply.Answer) {
            store.markSlotFailed(link, problem ?: "the request failed", retry)

            return
        }

        try {
            store.appendNext(id, outcome.json)
        } catch (error: RuneReadError) {
            store.markSlotFailed(link, error.message.orEmpty(), retry)
        }
    }

    public fun onNavigate(handler: NavigateHandler) {
        navigate = handler
    }

    public fun onAction(kind: String, handler: ActionHandler) {
        handlers[kind] = handler
    }

    public fun onConfirm(handler: ConfirmHandler) {
        confirm = handler
    }

    private companion object {
        const val SERVER_ERROR = 500
    }
}
