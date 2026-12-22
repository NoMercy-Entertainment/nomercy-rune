// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.realtime

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

public enum class RealtimeState { Online, Reconnecting, Offline }

public enum class RealtimeMethod { Join, Leave, Resync, Send }

/**
 * What the engine needs of a connection: a SignalR hub, a socket, a test fake.
 * The engine writes and reads the JSON text itself, so the connection's own JSON settings never shape the data.
 */
public interface RealtimeLink {
    public suspend fun invoke(method: RealtimeMethod, argument: String): String

    public fun onMessage(handler: (String) -> Unit)

    public fun onState(handler: (RealtimeState) -> Unit)
}

/** One connection, one room list and one resync after every (re)connect, so the rooms cannot drift. */
public class Realtime(private val link: RealtimeLink, private val scope: CoroutineScope) {
    private val _state = MutableStateFlow(RealtimeState.Offline)
    private val rooms = linkedSetOf<String>()
    private val versions = mutableMapOf<String, Long>()
    private val messages = mutableMapOf<String, MutableSet<(Envelope) -> Unit>>()
    private val reloads = mutableMapOf<String, MutableSet<() -> Unit>>()

    /** One state the whole app reads; the offline cache uses it too. */
    public val state: StateFlow<RealtimeState> = _state.asStateFlow()

    init {
        link.onMessage { text -> readEnvelope(text)?.let(::deliver) }
        link.onState { next ->
            _state.value = next
            if (next == RealtimeState.Online) scope.launch { rejoin() }
        }
    }

    /** The rooms this app wants; the only list, sent again on every connect. */
    public fun rooms(): List<String> = rooms.toList()

    public suspend fun join(room: String) {
        rooms += room
        if (_state.value == RealtimeState.Online) link.invoke(RealtimeMethod.Join, roomsText(listOf(room)))
    }

    public suspend fun leave(room: String) {
        rooms -= room
        versions -= room
        if (_state.value == RealtimeState.Online) link.invoke(RealtimeMethod.Leave, roomsText(listOf(room)))
    }

    public fun on(room: String, handler: (Envelope) -> Unit): () -> Unit = listen(messages, room, handler)

    /** The server no longer has what this room missed: what shows it loads again. */
    public fun onReload(room: String, handler: () -> Unit): () -> Unit = listen(reloads, room, handler)

    public suspend fun send(envelope: Envelope): RealtimeReply =
        readReply(link.invoke(RealtimeMethod.Send, envelope.toJson().toString()))

    private fun deliver(envelope: Envelope) {
        val version = envelope.version

        if (version != null) {
            val last = versions[envelope.topic]
            if (last != null && version <= last) return
            versions[envelope.topic] = version
        }

        messages[envelope.topic]?.toList()?.forEach { it(envelope) }
    }

    // A reconnect gives a new connection without its rooms: join them all, then fetch what was missed.
    // The server puts an app in some rooms itself, so what was missed goes by the rooms heard, not by the rooms joined.
    private suspend fun rejoin() {
        if (rooms.isNotEmpty()) link.invoke(RealtimeMethod.Join, roomsText(rooms))
        if (versions.isEmpty()) return

        val seen = JsonObject(versions.mapValues { (_, version) -> JsonPrimitive(version) })
        val missed = link.invoke(RealtimeMethod.Resync, seen.toString())

        for (resync in readResync(missed)) {
            if (resync.reload) {
                versions -= resync.room
                reloads[resync.room]?.toList()?.forEach { it() }
            }

            resync.envelopes.forEach(::deliver)
        }
    }

    private fun roomsText(list: Collection<String>): String = JsonArray(list.map(::JsonPrimitive)).toString()

    private fun <T> listen(listeners: MutableMap<String, MutableSet<T>>, room: String, handler: T): () -> Unit {
        listeners.getOrPut(room) { linkedSetOf() } += handler
        return { listeners[room]?.remove(handler) }
    }
}
