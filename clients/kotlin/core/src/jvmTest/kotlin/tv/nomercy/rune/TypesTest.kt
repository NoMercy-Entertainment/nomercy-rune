// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.generated.NMCard
import tv.nomercy.rune.generated.NMNavItem
import tv.nomercy.rune.generated.SetComponent
import tv.nomercy.rune.generated.setComponentOf

private fun label(component: SetComponent): String? = when (component) {
    is NMCard -> component.props.title
    is NMNavItem -> component.props.icon
    else -> null
}

class TypesTest {
    private val contract = referenceContract()

    @Test
    fun `the generated types of the reference set narrow a SetComponent to its own props with no cast`() {
        val card = ComponentData.fromJson(
            parseRune(
                """{"component":"NMCard","props":{"link":"/tv/1","mediaId":"1","mediaType":"tv",""" +
                    """"shows":"tv/1","title":"A title"}}""",
            ),
        )

        assertNotNull(card)

        val typed = setComponentOf(card)

        assertEquals("A title", typed?.let(::label))
        assertIs<NMCard>(typed)
        assertEquals("tv/1", typed.props.shows)
        assertNull(typed.props.year)
        assertNull(typed.props.actions)
        assertNull(typed.props.on)
    }

    @Test
    fun `the generated types of the reference set give nothing for a name the set does not have`() {
        assertNull(setComponentOf(ComponentData("NMNope", JsonObject(emptyMap()))))
    }

    @Test
    fun `the generated types of the reference set read every known component of every saved answer`() {
        var typed = 0
        var total = 0

        for (file in ANSWERS.listFiles { it.name.endsWith(".json") }.orEmpty().sortedBy { it.name }) {
            val json = readAnswerFile(file.name)
            val keys = (json as? JsonObject)?.keys ?: continue
            val slots = when {
                "slots" in keys -> readPage(json, contract).value.slots
                json["components"] is JsonArray ->listOf(readSlot(json, contract).value)
                else -> continue
            }

            for (component in slots.flatMap { it.components }) {
                total += 1

                if (setComponentOf(ComponentData(component.component, component.props)) != null) typed += 1
            }
        }

        println("typed: $typed of $total known components")

        assertEquals(total, typed)
        assertTrue(total > 40)
    }

    @Test
    fun `the generated types of the reference set derive the shared wire types from their field lists`() {
        val slot = PageSlot.fromJson(parseRune("""{"key":["x"],"link":"/x","components":[]}"""))

        assertNotNull(slot)
        assertEquals("/x", slot.link)
        assertNull(slot.plugin)
        assertEquals(listOf("x"), slot.key)
    }
}
