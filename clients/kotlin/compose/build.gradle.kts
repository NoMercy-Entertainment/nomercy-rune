// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import org.gradle.api.tasks.testing.TestDescriptor
import org.gradle.api.tasks.testing.TestResult

plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.android.kmp.library)
    alias(libs.plugins.compose.multiplatform)
    alias(libs.plugins.compose.compiler)
}

group = "tv.nomercy.rune"
version = "0.0.0"

kotlin {
    explicitApi()

    compilerOptions {
        allWarningsAsErrors.set(true)
    }

    jvm()

    // The SDK path comes from ANDROID_HOME or the ignored local.properties (sdk.dir).
    android {
        namespace = "tv.nomercy.rune.compose"
        compileSdk = 36
        minSdk = 29
    }

    // These two build on a Mac only. On other machines Gradle leaves them out.
    iosArm64()
    iosSimulatorArm64()

    sourceSets {
        // No material: this library has no looks.
        commonMain.dependencies {
            api(project(":core"))
            api(libs.compose.runtime)
            api(libs.compose.foundation)
            api(libs.compose.ui)
        }

        // The test host for the tests of a kit: it mounts a page from JSON with a fake transport.
        jvmMain.dependencies {
            api(libs.compose.ui.test)
            api(compose.desktop.currentOs)
        }

        jvmTest {
            languageSettings.optIn("kotlinx.coroutines.ExperimentalCoroutinesApi")
            languageSettings.optIn("androidx.compose.ui.test.ExperimentalTestApi")
        }

        jvmTest.dependencies {
            implementation(kotlin("test"))
            implementation(libs.kotlinx.coroutines.test)
        }
    }
}

tasks.named<Test>("jvmTest") {
    // The tests read the saved answers of the repo from here.
    systemProperty("rune.answers", rootDir.resolve("../../reference/answers").canonicalPath)

    testLogging {
        events("passed", "failed", "skipped")
        showStandardStreams = true
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
    }

    afterSuite(
        KotlinClosure2<TestDescriptor, TestResult, Unit>({ suite, result ->
            if (suite.parent == null) {
                println("Compose tests: ${result.testCount}, failures: ${result.failedTestCount}, skipped: ${result.skippedTestCount}")
            }
        }),
    )
}
