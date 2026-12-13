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
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import tv.nomercy.rune.RuneClient
import tv.nomercy.rune.Text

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
}

internal val LocalRune = compositionLocalOf<RuneContext?> { null }

@Composable
public fun RuneProvider(
    client: RuneClient,
    registry: RuneRegistry,
    translate: RuneTranslate = PlainTranslate,
    timers: RuneTimers? = null,
    content: @Composable () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val context = remember(client, registry, translate, timers) {
        RuneContext(client, registry, translate, timers ?: CoroutineTimers(scope), scope)
    }

    CompositionLocalProvider(LocalRune provides context, content = content)
}

@Composable
public fun rune(): RuneContext =
    LocalRune.current ?: error("Rune is not set up: wrap the page in RuneProvider(client, registry, translate) first.")
