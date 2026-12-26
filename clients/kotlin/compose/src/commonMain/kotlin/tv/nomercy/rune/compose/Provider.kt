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
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import tv.nomercy.rune.RuneClient
import tv.nomercy.rune.Text
import tv.nomercy.rune.UiAction

// The one timer of the layer (long press). The tests of a kit pass a fake one.
public fun interface RuneTimerHandle {
    public fun cancel()
}

public interface RuneTimers {
    public fun set(ms: Long, handler: () -> Unit): RuneTimerHandle
}

// The default timer: a coroutine that waits.
public class CoroutineTimers(private val scope: CoroutineScope) : RuneTimers {
    override fun set(ms: Long, handler: () -> Unit): RuneTimerHandle {
        val job = scope.launch {
            delay(ms)
            handler()
        }

        return RuneTimerHandle { job.cancel() }
    }
}

public typealias RuneTranslate = (Text) -> String

public val PlainTranslate: RuneTranslate = {
    when (it) {
        is Text.Plain -> it.value
        is Text.Keyed -> it.key
    }
}

public class RuneContext internal constructor(
    public val client: RuneClient,
    public val registry: RuneRegistry,
    public val translate: RuneTranslate,
    public val timers: RuneTimers,
    internal val scope: CoroutineScope,
) {
    internal val tracker: FocusTracker = FocusTracker()
    internal val drops: DropRegistry = DropRegistry()

    // The items of the "menu" action that is open, or null.
    internal var menuItems: List<UiAction>? by mutableStateOf(null)
}

// The defaults of the actions a client runs by itself. A handler the host registered first stays.
private fun RuneContext.registerDefaults(share: RuneShare?) {
    if (!client.hasAction("menu")) client.onAction("menu") { action, _ -> menuItems = action.items }

    if (share != null && !client.hasAction("share")) client.onAction("share") { action, _ -> share.share(action.target) }
}

// The server's word for a text, else the app's own. For a handler outside a view: a confirm, a message.
public fun serverFirst(client: RuneClient, translate: RuneTranslate): RuneTranslate =
    { text -> client.store.words.say(text) ?: translate(text) }

// Reads the table as state, so a view that shows a text draws again when new words come.
@Composable
private fun rememberServerFirst(client: RuneClient, translate: RuneTranslate): RuneTranslate {
    val table = client.store.words.table.collectAsState()

    return remember(client, translate, table) {
        val said = serverFirst(client, translate)

        return@remember { text ->
            table.value
            said(text)
        }
    }
}

internal val LocalRune =compositionLocalOf<RuneContext?> { null }

@Composable
public fun RuneProvider(
    client: RuneClient,
    registry: RuneRegistry,
    translate: RuneTranslate = PlainTranslate,
    timers: RuneTimers? = null,
    // What a "share" action does. Defaults to the share of the platform.
    share: RuneShare? = null,
    content: @Composable () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val platformShare = rememberPlatformShare()
    val said = rememberServerFirst(client, translate)
    val context = remember(client, registry, said, timers) {
        RuneContext(client, registry, said, timers ?: CoroutineTimers(scope), scope)
    }

    remember(context, share, platformShare) { context.registerDefaults(share ?: platformShare) }

    CompositionLocalProvider(LocalRune provides context, content = content)
}

@Composable
public fun rune(): RuneContext =
    LocalRune.current ?: error("Rune is not set up: wrap the page in RuneProvider(client, registry, translate) first.")
