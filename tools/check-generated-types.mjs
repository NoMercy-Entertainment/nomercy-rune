// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The generated types in the repo must be what tools/generate-types.mjs makes today.
//
// Usage: node check-generated-types.mjs
//
// Makes each file again in the temp folder and compares it with the committed file.
// A set's types are generated, never typed. Exit code 1 when a file differs.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

// Each set: its contract file and the generated file that is committed for it.
const KOTLIN = 'clients/kotlin/core/src';
const SETS = [
    ['generate-types.mjs', 'reference/answers/rune-contract.json', 'clients/web/core/test/generated/reference-set.ts'],
    ['generate-kotlin.mjs', 'reference/answers/rune-contract.json', `${KOTLIN}/jvmTest/kotlin/tv/nomercy/rune/generated/ReferenceSet.kt`],
    // The engine's own shapes: the generator reads them from clients/web/core/src/wire.ts.
    ['generate-kotlin.mjs', '--wire', `${KOTLIN}/commonMain/kotlin/tv/nomercy/rune/Wire.kt`],
];

const folder = mkdtempSync(join(tmpdir(), 'rune-types-'));
const failures = [];

for (const [index, [tool, contract, committed]] of SETS.entries()) {
    const fresh = join(folder, `set-${index}.${committed.split('.').at(-1)}`);
    const input = contract === '--wire' ? [contract] : [join(ROOT, contract)];
    const made = spawnSync(process.execPath, [join(ROOT, 'tools', tool), ...input, fresh], { encoding: 'utf8' });
    if (made.status !== 0) {
        failures.push(`${committed}: the generator failed: ${made.stderr.trim()}`);
        continue;
    }
    // The first line names the contract file, so it must match too: it is the same for both.
    if (readFileSync(fresh, 'utf8') !== readFileSync(join(ROOT, committed), 'utf8')) {
        failures.push(`${committed}: differs from a fresh run of ${tool} for ${contract}`);
    }
}

rmSync(folder, { recursive: true, force: true });
console.log(`sets: ${SETS.length}; differing: ${failures.length}`);
for (const failure of failures) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
