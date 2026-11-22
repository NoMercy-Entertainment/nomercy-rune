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
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class WireTest {
    private val contract = referenceContract()

    @Test
    fun `the shared wire shapes match the contract file name and required and type of every field`() {
        for ((name, shape) in wireShapes) {
            val described = contract.shapes[name]

            assertNotNull(described, "the contract describes $name")
            assertEquals(described, shape, name)
        }
    }

    @Test
    fun `the base shapes are the same description as the shared shapes`() {
        for ((name, shape) in contract.base.shapes) {
            assertEquals(contract.shapes[name], shape, name)
        }
    }

    @Test
    fun `the four abilities are the base props of the contract`() {
        assertEquals(contract.base.props, baseProps)
    }

    @Test
    fun `Text its fields are the ones the contract describes`() {
        assertEquals(
            ShapeSpec(
                mapOf(
                    "key" to FieldSpec("string", required = true),
                    "values" to FieldSpec("any"),
                ),
            ),
            contract.shapes["Text"],
        )
    }

    @Test
    fun `the shapes the contract names for the engine are exactly the shapes the package holds`() {
        assertEquals((wireShapes.keys + "Text").sorted(), contract.engineShapes)
    }

    @Test
    fun `the contract describes one component on the wire`() {
        assertEquals(
            ShapeSpec(
                mapOf(
                    "component" to FieldSpec("string", required = true),
                    "props" to FieldSpec("map<any>", required = true),
                ),
            ),
            contract.envelope,
        )
    }

    @Test
    fun `field_minDate the first date or time or dateTime is a text on the wire`() {
        assertEquals(FieldSpec("string"), wireShapes.getValue("FieldRule").fields["minDate"])
    }

    @Test
    fun `field_maxDate the last date or time or dateTime is a text on the wire`() {
        assertEquals(FieldSpec("string"), wireShapes.getValue("FieldRule").fields["maxDate"])
    }

    @Test
    fun `the contract lists every field type`() {
        assertEquals(16, contract.base.fieldTypes.size)
        assertTrue(contract.base.fieldTypes.contains("dateTime"))
    }
}
