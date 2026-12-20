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
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

// A test name cannot hold a dot or a colon on the JVM. The ability id of a test name has "_" for ".":
// the ability update.pageLoad is the word update_pageLoad (tools/check-abilities.mjs reads it so).
class ReadTest {
    private val contract = referenceContract()
    private val open = openContract()
    private val emptyState = parseRune("""{"component":"ShopInput","props":{"title":"Nothing here"}}""")
    private val navItem = parseRune("""{"component":"ProductTile","props":{"price":"5.50","shows":"product/1","title":"Lamp"}}""")

    private fun slotOf(vararg components: JsonElement): JsonElement = buildJsonObject {
        put("key", JsonArray(listOf(JsonPrimitive("x"))))
        put("link", "/x")
        put("components", JsonArray(components.toList()))
    }

    private fun usableOf(component: ReadComponent?): Boolean? = (component as? ReadComponent.Known)?.usable

    private fun kindsAndPaths(problems: List<ReadProblem>) = problems.map { it.kind to it.path }

    @Test
    fun `reads a good slot with no problems`() {
        val result = readSlot(slotOf(emptyState, navItem), contract)

        assertEquals(emptyList(), result.problems)
        assertEquals(listOf("ShopInput", "ProductTile"), result.value.components.map { it.component })
    }

    @Test
    fun `keeps an unknown component and reports unknownComponent once and reads its neighbours`() {
        val nope = parseRune("""{"component":"Nope","props":{"anything":1}}""")
        val result = readSlot(slotOf(emptyState, nope, navItem), contract)

        assertEquals(1, result.problems.size)
        assertEquals(ProblemKind.UnknownComponent, result.problems[0].kind)
        assertEquals("$.components[1]", result.problems[0].path)
        assertTrue(result.problems[0].message.contains("Nope"))

        val (first, second, third) = result.value.components

        assertEquals(
            ReadComponent.Unknown("Nope", parseRune("""{"anything":1}""") as JsonObject),
            second,
        )
        assertEquals(listOf<Boolean?>(true, true), listOf(usableOf(first), usableOf(third)))
    }

    @Test
    fun `keeps an unknown field and reports unknownField and stays usable`() {
        val newer = parseRune("""{"component":"ShopInput","props":{"title":"Nothing","newerField":7}}""")
        val result = readSlot(slotOf(newer), contract)

        assertEquals(
            listOf(ProblemKind.UnknownField to "$.components[0].props.newerField"),
            kindsAndPaths(result.problems),
        )

        val component = result.value.components[0]

        assertEquals(parseRune("""{"title":"Nothing","newerField":7}"""), component.props)
        assertEquals(true, usableOf(component))
    }

    @Test
    fun `reports badField with the path for a missing required field and marks only that component`() {
        val noTitle = parseRune("""{"component":"ProductTile","props":{"price":"5.50"}}""")
        val result = readSlot(slotOf(emptyState, noTitle, navItem), contract)

        assertEquals(
            listOf(ProblemKind.BadField to "$.components[1].props.title"),
            kindsAndPaths(result.problems),
        )
        assertEquals(listOf<Boolean?>(true, false, true), result.value.components.map(::usableOf))
    }

    @Test
    fun `reports badField for a wrong type`() {
        val wrong = parseRune("""{"component":"ProductTile","props":{"price":5,"title":"Lamp"}}""")
        val result = readSlot(slotOf(wrong), contract)

        assertEquals(
            listOf(ProblemKind.BadField to "$.components[0].props.price"),
            kindsAndPaths(result.problems),
        )
    }

    @Test
    fun `tells an integer from a fraction by how the number is written`() {
        fun write(maxLength: String) = parseRune(
            """{"key":["x"],"link":"/x","components":[{"component":"ShopInput","props":""" +
                """{"title":"t","field":{"name":"x","maxLength":$maxLength}}}]}""",
        )

        val integer = readSlot(write("7"), contract)
        val fraction = readSlot(write("7.0"), contract)

        assertEquals(emptyList(), integer.problems)
        assertEquals(
            listOf(ProblemKind.BadField to "$.components[0].props.field.maxLength"),
            kindsAndPaths(fraction.problems),
        )
        assertEquals(false, usableOf(fraction.value.components[0]))
    }

    @Test
    fun `reads children at any depth and an unknown grandchild leaves the parent and neighbours usable`() {
        val nope = """{"component":"Nope","props":{}}"""
        val nav = """{"component":"ProductTile","props":{"price":"5.50","shows":"product/1","title":"Lamp"}}"""
        val grid = parseRune(
            """{"component":"Box","props":{"items":[$nav,{"component":"Box","props":{"items":[$nope,$nav]}}]}}""",
        )
        val result = readSlot(slotOf(grid, emptyState), open)

        assertEquals(
            listOf(ProblemKind.UnknownComponent to "$.components[0].props.items[1].props.items[0]"),
            kindsAndPaths(result.problems),
        )
        assertEquals(listOf<Boolean?>(true, true), result.value.components.map(::usableOf))
    }

    @Test
    fun `accepts the contract names the children a parent takes`() {
        assertEquals(
            listOf("TestInput", "TestTile"),
            contract.components["TestGroup"]?.fields?.get("items")?.accepts,
        )
        assertNull(open.components["Box"]?.fields?.get("items")?.accepts)
    }

    @Test
    fun `accepts a child the parent does not take is reported as badChild with its path and kept and the parent stays usable`() {
        val input = """{"component":"TestInput","props":{"title":"Name"}}"""
        val group = parseRune(
            """{"component":"TestGroup","props":{"items":[$input,""" +
                """{"component":"ProductTile","props":{"price":"5.50","title":"Lamp"}}]}}""",
        )
        val result = readSlot(slotOf(group, emptyState), contract)

        assertEquals(1, result.problems.size)
        assertEquals(ProblemKind.BadChild, result.problems[0].kind)
        assertEquals("$.components[0].props.items[1]", result.problems[0].path)
        assertTrue(result.problems[0].message.contains("ProductTile"))

        val (parent, other) = result.value.components
        val kept = parent.props["items"]

        assertEquals(2, (kept as JsonArray).size)
        assertEquals(listOf<Boolean?>(true, true), listOf(usableOf(parent), usableOf(other)))
    }

    @Test
    fun `accepts a child the parent takes gives no problem`() {
        val input = """{"component":"TestInput","props":{"title":"Name"}}"""
        val group = parseRune("""{"component":"TestGroup","props":{"items":[$input]}}""")

        assertEquals(emptyList(), readSlot(slotOf(group), contract).problems)
    }

    @Test
    fun `marks a bad child unusable and keeps the parent usable`() {
        val row = parseRune("""{"component":"ShopRow","props":{"items":[{"component":"ProductTile","props":{"price":5}}]}}""")
        val result = readSlot(slotOf(row), contract)

        assertEquals(
            listOf(
                "$.components[0].props.items[0].props.price",
                "$.components[0].props.items[0].props.title",
            ),
            result.problems.map { it.path }.sorted(),
        )
        assertEquals(true, usableOf(result.value.components[0]))
    }

    @Test
    fun `throws only when the top level is not a slot`() {
        assertFailsWith<RuneReadError> { readSlot(JsonArray(emptyList()), contract) }
        assertFailsWith<RuneReadError> { readSlot(parseRune("""{"key":[]}"""), contract) }
    }

    @Test
    fun `reads a page and finds a planted problem in a slot`() {
        val page = buildJsonObject {
            put("key", JsonArray(listOf(JsonPrimitive("p"))))
            put(
                "slots",
                JsonArray(listOf(slotOf(emptyState), slotOf(parseRune("""{"component":"Nope","props":{}}""")))),
            )
        }
        val result = readPage(page, contract)

        assertEquals(
            listOf(ProblemKind.UnknownComponent to "$.slots[1].components[0]"),
            kindsAndPaths(result.problems),
        )
        assertEquals(2, result.value.slots.size)
    }

    @Test
    fun `throws only when the top level is not a page`() {
        assertFailsWith<RuneReadError> { readPage(JsonPrimitive("text"), contract) }
        assertFailsWith<RuneReadError> { readPage(parseRune("""{"key":[]}"""), contract) }
    }

    @Test
    fun `reads a write answer and reports a wrong field`() {
        assertEquals(
            emptyList(),
            readWriteAnswer(parseRune("""{"status":"ok","message":{"key":"Done"}}"""), contract).problems,
        )

        val wrong = readWriteAnswer(parseRune("""{"status":"ok","change":{"updated":"product/1"}}"""), contract)

        assertEquals(listOf(ProblemKind.BadField to "$.change.updated"), kindsAndPaths(wrong.problems))
        assertFailsWith<RuneReadError> { readWriteAnswer(parseRune("""{"message":"x"}"""), contract) }
    }

    private val minimalContract = """
        {"version":1,"engineShapes":[],"envelope":{"fields":{}},
         "base":{"props":{},"shapes":{},"fieldTypes":[]},
         "components":%COMPONENTS%,
         "shapes":{"PageAnswer":{"fields":{}},"PageSlot":{"fields":{}},"WriteAnswer":{"fields":{}}}}
    """.trimIndent()

    private fun contractWith(type: String) = parseRune(
        minimalContract.replace("%COMPONENTS%", """{"Box":{"fields":{"title":{"type":"$type"}}}}"""),
    )

    @Test
    fun `readContract reads an enum shape of values and checks a field against it`() {
        val raw = readAnswerFile("rune-contract.json") as JsonObject
        val box = parseRune("""{"fields":{"kind":{"type":"Kind"}}}""")
        val kind = parseRune("""{"values":["small","large"]}""")
        val withKind = readContract(
            JsonObject(
                raw + mapOf(
                    "components" to JsonObject(raw["components"] as JsonObject + ("Box" to box)),
                    "shapes" to JsonObject(raw["shapes"] as JsonObject + ("Kind" to kind)),
                ),
            ),
        )
        fun slotWith(value: String) = slotOf(parseRune("""{"component":"Box","props":{"kind":"$value"}}"""))

        assertEquals(emptyList(), readSlot(slotWith("small"), withKind).problems)
        assertEquals(
            listOf("$.components[0].props.kind"),
            readSlot(slotWith("huge"), withKind).problems.map { it.path },
        )
    }

    private fun newerContract(): Contract {
        val raw = readAnswerFile("rune-contract.json") as JsonObject
        val box = parseRune(
            """{"fields":{"kind":{"type":"Kind"},"kinds":{"type":"list<Kind>"},"options":{"type":"list<FieldOption>"},""" +
                """"note":{"type":"string"},"need":{"type":"string","required":true}}}""",
        )
        val kind = parseRune("""{"values":["small","large"]}""")

        return readContract(
            JsonObject(
                raw + mapOf(
                    "components" to JsonObject(raw["components"] as JsonObject + ("Box" to box)),
                    "shapes" to JsonObject(raw["shapes"] as JsonObject + ("Kind" to kind)),
                ),
            ),
        )
    }

    private fun readBox(propsJson: String, withNeed: Boolean = true): Pair<List<String>, ReadComponent.Known> {
        val need = if (withNeed) """"need":"x",""" else ""
        val component = parseRune("""{"component":"Box","props":{$need$propsJson}}""")
        val result = readSlot(slotOf(component), newerContract())

        return result.problems.map { it.path } to (result.value.components.single() as ReadComponent.Known)
    }

    @Test
    fun `a newer server keeps an unknown enum word, reports it and stays usable`() {
        val (paths, box) = readBox(""""kind":"huge","kinds":["large","huge"]""")

        assertEquals(listOf("$.components[0].props.kind", "$.components[0].props.kinds[1]"), paths)
        assertTrue(box.usable)
        assertEquals(parseRune("""["large","huge"]"""), box.props["kinds"])
    }

    @Test
    fun `a newer server leaves a list entry that does not fit out and keeps the rest`() {
        val (paths, box) = readBox(""""options":[{"label":"A","value":"a"},{"label":"B"},7,{"label":"C","value":"c"}]""")

        assertEquals(listOf("$.components[0].props.options[1].value", "$.components[0].props.options[2]"), paths)
        assertTrue(box.usable)
        assertEquals(parseRune("""[{"label":"A","value":"a"},{"label":"C","value":"c"}]"""), box.props["options"])
    }

    @Test
    fun `a null on a field that is not required counts as absent`() {
        val (paths, box) = readBox(""""note":null,"options":[{"label":"A","value":"a","disabled":null}]""")

        assertEquals(emptyList(), paths)
        assertTrue(box.usable)
        assertFalse(box.props.containsKey("note"))
    }

    @Test
    fun `a page never loses a slot, whatever is wrong inside it`() {
        val divider = """{"component":"ShopInput","props":{"title":"ok"}}"""
        val second = """{"key":["b"],"link":"/b","components":[$divider]}"""

        fun slots(first: String): List<String> {
            val page = parseRune("""{"key":["p"],"slots":[{"key":["a"],"link":"/a",$first},$second]}""")

            return readPage(page, contract).value.slots.map { "${it.link}(${it.components.size})" }
        }

        assertEquals(listOf("/a(2)", "/b(1)"), slots(""""components":[$divider,7]"""))
        assertEquals(listOf("/a(1)", "/b(1)"), slots(""""plugin":5,"components":[$divider]"""))
        assertEquals(listOf("/a(1)", "/b(1)"), slots(""""update":[{"when":"x"},{"when":5}],"components":[$divider]"""))
    }

    @Test
    fun `a missing or null required prop still makes the component unusable`() {
        assertFalse(readBox("", withNeed = false).second.usable)
        assertFalse(readBox(""""need":null""", withNeed = false).second.usable)
        assertFalse(readBox(""""note":5""").second.usable)
    }

    @Test
    fun `readContract reads the reference contract file`() {
        assertTrue(contract.components.containsKey("ProductTile"))
    }

    @Test
    fun `readContract throws a RuneContractError with the path on a wrong form`() {
        assertEquals(1.0, readContract(contractWith("string")).version)
        assertFailsWith<RuneContractError> { readContract(JsonArray(emptyList())) }

        val version = assertFailsWith<RuneContractError> { readContract(parseRune("""{"version":"one"}""")) }

        assertTrue(version.message.orEmpty().contains("$.version"))

        val unknown = assertFailsWith<RuneContractError> { readContract(contractWith("Nope")) }

        assertTrue(unknown.message.orEmpty().contains("$.components.Box.fields.title.type"))
        assertFailsWith<RuneContractError> { readContract(contractWith("list<Nope>")) }
    }

    @Test
    fun `readContract names the path when the lists the generator needs are missing`() {
        val noEngineShapes = minimalContract.replace(""""engineShapes":[],""", "")
            .replace("%COMPONENTS%", "{}")
        val noFieldTypes = minimalContract.replace(""","fieldTypes":[]""", "")
            .replace("%COMPONENTS%", "{}")

        val engine = assertFailsWith<RuneContractError> { readContract(parseRune(noEngineShapes)) }
        val types = assertFailsWith<RuneContractError> { readContract(parseRune(noFieldTypes)) }

        assertTrue(engine.message.orEmpty().contains("$.engineShapes"))
        assertTrue(types.message.orEmpty().contains("$.base.fieldTypes"))
        assertTrue(contract.engineShapes.contains("FieldRule"))
    }
}
