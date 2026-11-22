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

// Gradle gives the folder of the saved answers (see core/build.gradle.kts).
val ANSWERS: File = File(
    System.getProperty("rune.answers") ?: error("the system property rune.answers is not set"),
)

fun readAnswerFile(name: String): JsonElement = parseRune(File(ANSWERS, name).readText())

fun referenceContract(): Contract = readContract(readAnswerFile("rune-contract.json"))
