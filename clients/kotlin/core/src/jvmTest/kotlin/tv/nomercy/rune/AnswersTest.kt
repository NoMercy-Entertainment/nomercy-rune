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
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject

private enum class Outcome { Page, Slot, WriteAnswer, Problem, Skipped }

private class Rule(val says: String, val has: String, val outcome: Outcome)

// The first rule whose top-level key the file has decides. A file that fits no rule fails the test.
private val RULES = listOf(
    Rule("an OpenAPI document has \"openapi\"", "openapi", Outcome.Skipped),
    Rule("the contract file has \"shapes\"", "shapes", Outcome.Skipped),
    Rule("a translation table has \"texts\"", "texts", Outcome.Skipped),
    Rule("a page has \"slots\"", "slots", Outcome.Page),
    Rule("a write answer has \"status\"", "status", Outcome.WriteAnswer),
    Rule("a slot has \"components\"", "components", Outcome.Slot),
    Rule("a body that is no problem details has \"error\" (ProblemTest.kt reads it)", "error", Outcome.Skipped),
)

// A failed request is problem details (RFC 9457): its "status" is the HTTP number, a write answer's is "ok".
private val PROBLEM = Rule("problem details have \"status\" as a number", "status", Outcome.Problem)

// A 204 (a slot with nothing to show) has no body: its file holds null.
private val NO_CONTENT = Rule("no content (a 204) is null", "", Outcome.Skipped)

private fun decide(json: JsonElement): Rule? {
    if (json is JsonNull) return NO_CONTENT

    val obj = json as? JsonObject

    if (obj?.get("status").asString() == null && obj?.get("status") != null) return PROBLEM

    return RULES.firstOrNull { it.has in (obj?.keys ?: emptySet()) }
}

private fun problemsOf(outcome: Outcome, json: JsonElement, contract: Contract): List<ReadProblem> = when (outcome) {
    Outcome.Problem -> emptyList()
    Outcome.Page -> readPage(json, contract).problems
    Outcome.Slot -> readSlot(json, contract).problems
    Outcome.WriteAnswer -> readWriteAnswer(json, contract).problems
    Outcome.Skipped -> emptyList()
}

class AnswersTest {
    private val contract = referenceContract()
    private val files = ANSWERS.listFiles { file -> file.name.endsWith(".json") }.orEmpty().map { it.name }.sorted()

    @Test
    fun `puts every file under one rule`() {
        val unruled = files.filter { decide(readAnswerFile(it)) == null }

        assertEquals(emptyList(), unruled)
    }

    @Test
    fun `gives 0 problems for each page and slot and write answer`() {
        val counts = Outcome.entries.associateWith { mutableListOf<String>() }
        val found = mutableListOf<String>()

        for (name in files) {
            val json = readAnswerFile(name)
            val rule = decide(json) ?: continue

            counts.getValue(rule.outcome).add(name)

            for (problem in problemsOf(rule.outcome, json, contract)) {
                found.add("$name ${problem.kind.id} ${problem.path} ${problem.message}")
            }
        }

        val skipped = counts.getValue(Outcome.Skipped).joinToString("; ") { name ->
            "$name (${decide(readAnswerFile(name))?.says})"
        }
        val pages = counts.getValue(Outcome.Page).size
        val slots = counts.getValue(Outcome.Slot).size
        val writes = counts.getValue(Outcome.WriteAnswer).size

        println("read: $pages pages, $slots slots, $writes write answers; skipped: $skipped; problems: ${found.size}")

        assertEquals(emptyList(), found)
        assertTrue(pages + slots + writes > 25)
    }
}
