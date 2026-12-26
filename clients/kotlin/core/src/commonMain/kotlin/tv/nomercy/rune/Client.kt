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
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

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
    // The server's status ("ok"), or "failed", "canceled" or "unhandled" when no answer was used.
    val status: String,
    val message: Text? = null,
    // A failed request: the problem details of the server (RFC 9457). Null for a network failure.
    val problem: ProblemDetails? = null,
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

    TransportResponse(response.status, bodyOfText(text))
}

// An answer that is no JSON (a proxy's HTML page) is kept as its text: the reader of a problem makes a problem of it.
private fun bodyOfText(text: String): JsonElement = when {
    text == "" -> JsonNull
    else -> try {
        parseRune(text)
    } catch (error: SerializationException) {
        JsonPrimitive(text)
    }
}

private sealed interface Reply {
    class Answer(val status: Int, val json: JsonElement) : Reply

    class Failure(val message: String) : Reply
}

private class Failure(val message: String, val problem: ProblemDetails?)

private class Ticket(val epoch: Int, val address: String, val seq: Int)

private fun isSuccess(status: Int): Boolean = status in 200..299

private const val NO_CONTENT = 204
private const val NOT_FOUND = 404

private fun hasNoContent(outcome: Reply): Boolean = outcome is Reply.Answer && outcome.status == NO_CONTENT

// The body a request sends: the body of the action, with the values of a form laid over it by name.
private fun bodyOf(action: ActionData, values: JsonElement?): JsonElement? {
    val own = action.body

    if (values !is JsonObject) return own
    if (own == null) return values

    return if (own is JsonObject) JsonObject(own + values) else own
}

// What a slot is asked with after a choice: what it was asked with before, with the new values over it by name.
private fun over(before: JsonElement?, chosen: JsonElement?): JsonElement? {
    if (chosen == null) return before

    return if (before is JsonObject && chosen is JsonObject) JsonObject(before + chosen) else chosen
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
    private val loadingSlots = mutableSetOf<String>()

    // The link of the page the store holds.
    private var opened: String? = null

    // The changes heard while the page is being left; null while it is not.
    private var heldChanges: MutableList<Change>? = null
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

        Reply.Answer(response.status, response.json)
    } catch (error: CancellationException) {
        throw error
    } catch (error: Exception) {
        Reply.Failure(error.message ?: "the request failed")
    }

    // Why a request did not give an answer to use: no answer at all, or a status of 300 or more, read as problem details.
    private fun failure(outcome: Reply): Failure? = when {
        outcome is Reply.Failure -> Failure(outcome.message, null)
        outcome is Reply.Answer && !isSuccess(outcome.status) -> {
            val problem = readProblem(outcome.json, outcome.status)

            Failure(problem.title, problem)
        }
        else -> null
    }

    private fun slotOf(link: String): ReadSlot? = store.snapshot.value.page?.slots?.firstOrNull { it.link == link }

    // A slot that was asked with a body is asked again with the QUERY verb.
    private suspend fun ask(address: String, body: JsonElement?): Reply =
        send(if (body == null) "GET" else "QUERY", address, body)

    // Hands an answer to the store. One that failed or cannot be read marks its slot, and the content stays.
    private fun land(link: String, outcome: Reply, retry: suspend () -> Unit, use: (JsonElement) -> Unit) {
        val failed = failure(outcome)
        val again = { scope.launch { retry() }; Unit }

        if (failed != null || outcome !is Reply.Answer) {
            store.markSlotFailed(link, failed?.message ?: "the request failed", again, failed?.problem)

            return
        }

        try {
            use(outcome.json)
        } catch (error: RuneReadError) {
            store.markSlotFailed(link, error.message.orEmpty(), again)
        }
    }

    private suspend fun loadSlot(link: String, asked: JsonElement? = null) {
        val ticket = begin(link)

        loadingSlots.add(link)

        val outcome = ask(link, asked ?: slotOf(link)?.body)

        if (!isCurrent(ticket)) return

        loadingSlots.remove(link)

        // 204: the slot has nothing to show now. The page keeps it, empty, for its next update.
        if (hasNoContent(outcome)) {
            store.emptySlot(link)

            return
        }

        land(link, outcome, { loadSlot(link, asked) }) { store.replaceSlot(it) }
    }

    // Asks one component alone: the rest of its slot stays as it is.
    private suspend fun loadComponent(address: ComponentAddress) {
        val link = address.link
        val slotSeq = sequence[link]
        val ticket = begin(address.target)
        val outcome = ask(address.target, slotOf(link)?.body)

        // The slot was loaded again while this ran: that answer is the newer one.
        if (!isCurrent(ticket) || sequence[link] != slotSeq) return

        if (hasNoContent(outcome)) {
            store.replaceComponents(address)
        } else {
            land(link, outcome, { loadComponent(address) }) { store.replaceComponents(address, it) }
        }

        if (slotOf(link)?.components?.isEmpty() == true) loadSlot(link)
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
        close()
        heldChanges = null

        // Another page never shows the one before. A first page can start on an answer its host put in the store.
        if (opened != null && opened != link) store.dropPage()

        opened = link

        val ticket = begin(link)
        val outcome = send("GET", link)

        if (!isCurrent(ticket)) return

        val failed = failure(outcome)

        if (failed != null || outcome !is Reply.Answer) {
            // Gone, not out of reach: its last answer must not stand in for it.
            if ((outcome as? Reply.Answer)?.status == NOT_FOUND) store.dropPage()

            failPage(link, failed?.message ?: "the request failed", failed?.problem)

            return
        }

        try {
            store.setPage(outcome.json)
        } catch (error: RuneReadError) {
            failPage(link, error.message.orEmpty())

            return
        }

        startIntervals()
    }

    private fun failPage(link: String, message: String, problem: ProblemDetails? = null) {
        store.markPageFailed(message, { scope.launch { open(link) } }, problem)
    }

    public suspend fun shown() {
        val slots = store.snapshot.value.page?.slots.orEmpty()

        reloadAll(slots.filter { slot -> slot.update?.any { it.`when` == "pageLoad" } == true }.map { it.link })
    }

    public fun close() {
        epoch += 1
        loadingSlots.clear()
        timers.stop()
    }

    // A change that did not come from run: from a socket, for example.
    public suspend fun applyChange(change: Change) {
        heldChanges?.let { held ->
            held.add(change)

            return
        }

        val toReload = store.applyChange(change)
        // The answer on its way to a loading slot can be from before the change: that slot is asked again whole.
        val (late, alone) = toReload.componentsToReload.partition { it.link in loadingSlots }
        val slots = toReload.slotsToReload + late.map { it.link }.distinct()

        coroutineScope {
            launch { reloadAll(slots) }
            alone.forEach { address -> launch { loadComponent(address) } }
        }
    }

    private suspend fun sendRequest(action: ActionData, values: JsonElement?): RunResult {
        val body = bodyOf(action, values)
        val slot = if (action.method == "QUERY") slotOf(action.target) else null

        // A QUERY to a slot of this page is a read of that slot: a filter. Its answer is the slot, not a write answer.
        if (slot != null) {
            loadSlot(slot.link, over(slot.body, body))

            return RunResult("ok")
        }

        val outcome = send(action.method ?: "GET", action.target, body)

        if (outcome !is Reply.Answer) return RunResult("failed", Text.Plain((outcome as Reply.Failure).message))

        // A failed write did not happen: it is the problem details of the server, and no change is applied.
        if (!isSuccess(outcome.status)) return RunResult("failed", problem = readProblem(outcome.json, outcome.status))

        val answer = try {
            readWriteAnswer(outcome.json, contract)
        } catch (error: RuneReadError) {
            return RunResult("failed", Text.Plain(error.message.orEmpty()))
        }

        for (problem in answer.problems) {
            store.addProblem(problem.copy(path = "${action.target}:${problem.path}"))
        }

        val written = answer.value
        val result = RunResult(written.status, written.message)

        store.words.take(written.words)
        written.change?.let { applyChange(it) }

        return result
    }

    // The page can be about the very thing the write ends, so it hears no change until the next page opens.
    private suspend fun runAndLeave(action: ActionData, values: JsonElement?, leave: () -> Unit): RunResult {
        val waiting = mutableListOf<Change>()

        heldChanges = waiting

        val result = sendRequest(action, values)

        if (result.status == "ok") {
            leave()
        } else {
            heldChanges = null
            waiting.forEach { applyChange(it) }
        }

        return result
    }

    // False for an action no handler runs (a "play" with no player): the view hides its button.
    public fun canRun(action: ActionData): Boolean = when (action.kind) {
        "request", "navigate" -> true
        "menu" -> action.items.orEmpty().any { canRun(it.action) }
        else -> action.kind in handlers
    }

    public suspend fun run(action: ActionData, given: ActionContext = emptyMap()): RunResult {
        val values = given["values"]
        val context = given - "values"
        val confirmText = action.confirm

        if (confirmText != null) {
            val ask = confirm

            if (ask == null) {
                store.addProblem(
                    ReadProblem(
                        ProblemKind.NoConfirmHandler,
                        action.target,
                        "the action '${action.kind}' asks for a confirm and no confirm handler is set",
                    ),
                )

                return RunResult("unhandled")
            }

            if (!ask(confirmText, action)) return RunResult("canceled")
        }

        val go = navigate

        if (action.kind == "request") {
            val next = action.thenOpen

            return if (next == null || go == null) {
                sendRequest(action, values)
            } else {
                runAndLeave(action, values) { go(next, context + ("replace" to JsonPrimitive(true))) }
            }
        }

        if (action.kind == "navigate" && go != null) {
            go(action.target, context)

            return RunResult("ok")
        }

        val handler = handlers[action.kind]

        if (handler == null) {
            store.addProblem(
                ReadProblem(ProblemKind.UnknownAction, action.target, "no handler for the action kind '${action.kind}'"),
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

        pendingNext.add(id)

        val outcome = send("GET", next)

        pendingNext.remove(id)

        if (!isCurrent(ticket) || sequence[link] != slotSeq) return

        land(link, outcome, { loadNext(component) }) { store.appendNext(id, it) }
    }

    public fun onNavigate(handler: NavigateHandler) {
        navigate = handler
    }

    public fun onAction(kind: String, handler: ActionHandler) {
        handlers[kind] = handler
    }

    // Whether a handler is registered for the kind: a layer sets its default only when the host did not.
    public fun hasAction(kind: String): Boolean = kind in handlers

    public fun onConfirm(handler: ConfirmHandler) {
        confirm = handler
    }
}
