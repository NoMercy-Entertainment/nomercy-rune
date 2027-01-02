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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.IO

public class LastPages(
    scope: CoroutineScope,
    private val keptPages: () -> Int,
    disk: KeptPages? = null,
    dispatcher: CoroutineDispatcher = Dispatchers.IO,
) {
    private val onDisk = disk?.let { PagesOnDisk(scope, it, dispatcher) }
    private val pages = linkedMapOf<String, KeptPage>()

    public operator fun get(url: String): KeptPage? = pages[url]

    public fun keep(owner: String?, page: KeptPage): Unit {
        pages.remove(page.url)
        pages[page.url] = page
        if (owner != null) onDisk?.enqueue { put(owner, page) }
        if (pages.size > keptPages()) dropOldest(owner)
    }

    public fun hydrate(owner: String, merge: (List<KeptPage>) -> Unit): Unit {
        onDisk?.enqueue {
            val stored = load(owner)
            val kept = stored.takeLast(keptPages())
            (stored - kept.toSet()).forEach { drop(owner, it.url) }
            merge(kept)
        }
    }

    public fun putBefore(older: List<KeptPage>): Unit {
        val newer = LinkedHashMap(pages)
        pages.clear()
        older.forEach { page -> pages[page.url] = page }
        pages.putAll(newer)
    }

    public fun clear(owner: String?): Unit {
        pages.clear()
        if (owner != null) onDisk?.enqueue { forget(owner) }
    }

    private fun dropOldest(owner: String?) {
        val oldest = pages.keys.first()
        pages.remove(oldest)
        if (owner != null) onDisk?.enqueue { drop(owner, oldest) }
    }
}
