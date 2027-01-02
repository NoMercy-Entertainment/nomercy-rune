// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.query

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive

private class MemoryDisk : KeptPages {
    private val owners = mutableMapOf<String, LinkedHashMap<String, KeptPage>>()

    override fun load(owner: String): List<KeptPage> {
        owners.keys.retainAll(setOf(owner))
        return owners[owner]?.values?.toList().orEmpty()
    }

    override fun put(owner: String, page: KeptPage) {
        drop(owner, page.url)
        owners.getOrPut(owner) { linkedMapOf() }[page.url] = page
    }

    override fun drop(owner: String, url: String) {
        owners[owner]?.remove(url)
    }

    override fun forget(owner: String) {
        owners.remove(owner)
    }
}

internal class LastPagesTest {
    private val disk = MemoryDisk()
    private val owner = "owner"
    private val first = page("/first")
    private val second = page("/second")
    private val third = page("/third")

    private fun page(link: String) = KeptPage(link, "order", JsonPrimitive(link))

    private fun TestScope.newPages() = LastPages(backgroundScope, { 2 }, disk, StandardTestDispatcher(testScheduler))

    @Test
    fun newestAnswersSurviveRestartInOrderAndReplaceByAddress() = runTest {
        val pages = newPages()
        val replacement = first.copy(order = "changed")
        listOf(first, second, replacement, third).forEach { pages.keep(owner, it) }
        runCurrent()
        assertNull(pages[second.url])
        assertEquals(listOf(replacement, third), disk.load(owner))
        val restarted = newPages()
        restarted.hydrate(owner, restarted::putBefore)
        runCurrent()
        assertEquals(replacement, restarted[first.url])
        assertEquals(third, restarted[third.url])
    }

    @Test
    fun hydrationTrimsOldPagesAndPreservesFreshResults() = runTest {
        listOf(first, second, third).forEach { disk.put(owner, it) }
        val pages = newPages()
        pages.hydrate(owner, pages::putBefore)
        val fresh = second.copy(json = JsonPrimitive("fresh"))
        pages.keep(owner, fresh)
        runCurrent()
        assertNull(pages[first.url])
        assertEquals(fresh, pages[second.url])
        assertEquals(listOf(third, fresh), disk.load(owner))
    }

    @Test
    fun forgettingRunsAfterPendingWritesAndLocalPagesStayInMemory() = runTest {
        val pages = newPages()
        pages.keep(owner, first)
        pages.clear(owner)
        pages.keep(null, second)
        runCurrent()
        assertNull(pages[first.url])
        assertEquals(second, pages[second.url])
        assertEquals(emptyList(), disk.load(owner))
    }

    @Test
    fun anotherOwnerStartsWithoutPrivatePages() = runTest {
        disk.put(owner, first)
        val pages = newPages()
        pages.hydrate("other", pages::putBefore)
        runCurrent()
        assertNull(pages[first.url])
        assertEquals(emptyList(), disk.load(owner))
    }
}
