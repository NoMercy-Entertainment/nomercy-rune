// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The Kotlin client (clients/kotlin) passes its tests.
//
// Usage: node check-kotlin-client.mjs
//
// Runs the JVM tests of the modules core and compose in clients/kotlin, cleaned first, so the tests run every time.
// The environment variable RUNE_HEAVY_RUN names a launcher script (a PowerShell file that takes -Name, -WorkDir
// and -Command, runs the command detached and writes done.txt and log.txt). When it is set, Gradle starts through
// it, as on a machine with little memory. Else Gradle starts directly, as CI does.
// The last lines are the test counts of the two modules.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOTLIN = join(dirname(dirname(fileURLToPath(import.meta.url))), 'clients', 'kotlin');
const isWindows = process.platform === 'win32';
const GRADLE = [
    isWindows ? './gradlew.bat' : './gradlew', '--no-daemon',
    ':core:cleanJvmTest', ':core:jvmTest', ':compose:cleanJvmTest', ':compose:jvmTest',
];
const WAIT_MINUTES = 30;

function fail(step, output) {
    console.log(output.split(/\r?\n/).slice(-30).join('\n'));
    console.log(`FAIL ${step}`);
    process.exit(1);
}

function sleep(ms) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function runDirect() {
    const done = spawnSync(GRADLE[0], GRADLE.slice(1), { cwd: KOTLIN, encoding: 'utf8', shell: isWindows });
    return { exit: done.status, log: ((done.stdout ?? '') + (done.stderr ?? '')) };
}

function runThroughLauncher(launcher) {
    const started = spawnSync('powershell', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', launcher,
        '-Name', 'rune-kotlin', '-WorkDir', KOTLIN, '-Command', GRADLE.join(' '),
    ], { encoding: 'utf8' });
    const output = (started.stdout ?? '') + (started.stderr ?? '');
    const logFile = /^log:\s*(.+)$/m.exec(output)?.[1].trim();
    const doneFile = /^done:\s*(.+)$/m.exec(output)?.[1].trim();

    if (started.status !== 0 || logFile === undefined || doneFile === undefined) fail('the launcher did not start Gradle', output);

    const deadline = Date.now() + WAIT_MINUTES * 60_000;
    while (!existsSync(doneFile) && Date.now() < deadline) sleep(5000);

    if (!existsSync(doneFile)) fail(`Gradle did not finish in ${WAIT_MINUTES} minutes`, output);

    const exit = Number(/exit=(\d+)/.exec(readFileSync(doneFile, 'utf8'))?.[1] ?? 1);
    return { exit, log: readFileSync(logFile, 'utf8') };
}

const launcher = process.env.RUNE_HEAVY_RUN;
const { exit, log } = launcher ? runThroughLauncher(launcher) : runDirect();
const MODULES = [
    { name: 'kotlin core', line: /^Tests: (\d+), failures: (\d+), skipped: (\d+)$/m },
    { name: 'kotlin compose', line: /^Compose tests: (\d+), failures: (\d+), skipped: (\d+)$/m },
];

if (exit !== 0) fail(`gradle exit ${exit}`, log);

for (const module of MODULES) {
    const counts = module.line.exec(log);

    if (counts === null) fail(`no test count line of ${module.name} in the Gradle log`, log);
    if (Number(counts[1]) === 0) fail(`${module.name} ran no test`, log);
    if (Number(counts[2]) > 0) fail(`${module.name}: ${counts[2]} tests failed`, log);

    console.log(`${module.name}: Tests: ${counts[1]}, failures: ${counts[2]}, skipped: ${counts[3]}`);
}
