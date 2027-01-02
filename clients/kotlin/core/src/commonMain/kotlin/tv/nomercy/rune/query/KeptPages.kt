// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.query

import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement

public data class KeptPage(public val url: String, public val order: String, public val json: JsonElement)

public interface KeptPages {
    public fun load(owner: String): List<KeptPage>
    public fun put(owner: String, page: KeptPage): Unit
    public fun drop(owner: String, url: String): Unit
    public fun forget(owner: String): Unit
}

internal class PagesOnDisk(scope: CoroutineScope, store: KeptPages, dispatcher: CoroutineDispatcher) {
    private val jobs = Channel<KeptPages.() -> Unit>(Channel.UNLIMITED)

    init {
        scope.launch(dispatcher) {
            for (job in jobs) store.job()
        }.invokeOnCompletion { jobs.cancel() }
    }

    fun enqueue(job: KeptPages.() -> Unit) {
        jobs.trySend(job)
    }
}
