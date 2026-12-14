// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.FocusRule
import tv.nomercy.rune.LoadState
import tv.nomercy.rune.ReadComponent
import tv.nomercy.rune.ReadSlot
import tv.nomercy.rune.asBoolean
import tv.nomercy.rune.asString

private fun asComponent(value: JsonElement?): ReadComponent? {
    val obj = value as? JsonObject ?: return null
    val component = obj["component"].asString() ?: return null
    val props = obj["props"] as? JsonObject ?: return null

    return if (obj["known"].asBoolean() == false) {
        ReadComponent.Unknown(component, props)
    } else {
        ReadComponent.Known(component, props, obj["usable"].asBoolean() != false)
    }
}

private fun componentsOf(value: JsonElement?): List<ReadComponent> {
    asComponent(value)?.let { return listOf(it) }

    val list = (value as? JsonArray)?.map { asComponent(it) }

    return if (list.isNullOrEmpty() || list.any { it == null }) emptyList() else list.filterNotNull()
}

private fun keyOf(data: ReadComponent, index: Int): Any = data.props["id"].asString() ?: index

private class NodeScope(
    override val component: String,
    override val props: JsonObject,
    private val rune: RuneContext,
) : RuneNodeScope {
    private val on = onMapOf(props["on"])

    @Composable
    override fun Children(name: String) {
        for ((index, child) in componentsOf(props[name]).withIndex()) {
            key(keyOf(child, index)) { RuneNode(child) }
        }
    }

    override fun emit(event: String, payload: JsonElement?) {
        val action = on[event]?.takeUnless { isFixedTrigger(event) } ?: return

        rune.scope.launch { rune.client.run(action, eventContext(event, payload)) }
    }
}

// One component from the store. It finds the view in the registry and gives it the props.
@Composable
public fun RuneNode(data: ReadComponent) {
    val rune = rune()
    val usable = data is ReadComponent.Known && data.usable && rune.registry.has(data.component)
    val view = if (usable) rune.registry.resolve(data.component) else rune.registry.fallbackView()
    val props = data.props
    val submits = (props["on"] as? JsonObject)?.get("submit") != null
    val focus = FocusRule.fromJson(props["focus"])
    val trap = focus?.trap == true
    val group = focus?.group == true && !trap
    val parentForm = LocalFormScope.current
    val parentFocus = LocalFocusScope.current
    val id = props["id"].asString() ?: data.component

    val context = remember(id, submits, trap, group, parentForm, parentFocus) {
        NodeContext(
            form = if (submits) FormScope() else null,
            focus = if (trap || group) FocusScope(group = group, trap = trap, parent = parentFocus) else null,
            parentForm = parentForm,
            parentFocus = parentFocus,
        )
    }
    val scope = remember(data.component, props) { NodeScope(data.component, props, rune) }

    CompositionLocalProvider(
        LocalRuneNode provides context,
        LocalFormScope provides (context.form ?: parentForm),
        LocalFocusScope provides (context.focus ?: parentFocus),
    ) {
        with(scope) { view(props) }
    }
}

// The components of one slot, each on its id.
@Composable
public fun RuneSlot(slot: ReadSlot) {
    for ((index, data) in slot.components.withIndex()) {
        key(keyOf(data, index)) { RuneNode(data) }
    }
}

// The slots of a page in their order, one under the other.
@Composable
public fun RuneSlots(slots: List<ReadSlot>) {
    for (slot in slots) {
        key(slot.link) { RuneSlot(slot) }
    }
}

// A page: opens its link when it enters the composition, calls `shown`, and closes on leaving.
// `arrange` lets an app place slots itself, as a letter index beside the page.
@Composable
public fun RunePage(
    link: String,
    loading: @Composable () -> Unit = {},
    failed: @Composable (message: String, retry: () -> Unit) -> Unit = { _, _ -> },
    arrange: @Composable (slots: List<ReadSlot>) -> Unit = { RuneSlots(it) },
) {
    val rune = rune()
    val snapshot by rune.client.store.snapshot.collectAsState()

    // Another client (the app moved to another server address) opens the page again.
    val client = rune.client

    LaunchedEffect(client, link) {
        client.open(link)
        client.shown()
    }

    DisposableEffect(client, link) {
        onDispose { client.close() }
    }

    val page = snapshot.page

    if (page != null) {
        arrange(page.slots)
    } else {
        val state = snapshot.state

        if (state is LoadState.Failed) failed(state.message, state.retry) else loading()
    }
}
