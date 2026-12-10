// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune

import java.io.File
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

// Gradle gives the folder of the saved answers (see core/build.gradle.kts).
val ANSWERS: File = File(
    System.getProperty("rune.answers") ?: error("the system property rune.answers is not set"),
)

fun readAnswerFile(name: String): JsonElement = parseRune(File(ANSWERS, name).readText())

fun referenceContract(): Contract = readContract(readAnswerFile("rune-contract.json"))

// The reference contract plus Box: a plain container whose items take any component, to nest at any depth.
fun openContract(): Contract {
    val raw = readAnswerFile("rune-contract.json") as JsonObject
    val box = parseRune("""{"fields":{"items":{"type":"list<component>"}}}""")
    val components = JsonObject((raw["components"] as JsonObject) + ("Box" to box))

    return readContract(JsonObject(raw + ("components" to components)))
}
