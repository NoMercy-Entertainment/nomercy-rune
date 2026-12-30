// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// One command for every check. CI runs this. Run it before every push.
//
//   node tools/check-all.mjs
//
// 1. The library builds alone (no page, no fake data).
// 1b. The unit tests pass: the word table, the key rule RUNE0010, the translations request, the page link.
// 2. The reference: a fresh run of every page gives the same answers, byte for byte.
// 3. The answers follow the rules: ids, empty slots, text keys, action ids, the contract, no typed addresses.
// 4. The engine names no component of the example or the tests.
// 5. The generated TypeScript types are what the generator makes today.
// 6. The web client passes its own checks and tests.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ANSWERS = 'reference/answers';
const tool = (name, ...args) => [process.execPath, [join(ROOT, 'tools', name), ...args]];

const STEPS = [
    ['the library builds alone', ['dotnet', ['build', 'server/NoMercy.Rune/NoMercy.Rune.csproj',
        '-m:1', '-nodeReuse:false', '-p:UseSharedCompilation=false', '--nologo', '-v', 'q']]],
    ['the unit tests', ['dotnet', ['test', 'server/NoMercy.Rune.Tests/NoMercy.Rune.Tests.csproj',
        '-m:1', '-nodeReuse:false', '-p:UseSharedCompilation=false', '--nologo']]],
    ['the reference answers are the same', tool('check-reference.mjs')],
    ['component ids', tool('check-component-ids.mjs', ANSWERS)],
    ['empty slots', tool('check-empty-slots.mjs', ANSWERS)],
    ['text keys', tool('check-text-keys.mjs', ANSWERS, `${ANSWERS}/translations.nl.json`)],
    ['action ids', tool('check-action-ids.mjs', ANSWERS)],
    ['the contract', tool('check-contract.mjs', ANSWERS)],
    ['every ability has a test', tool('check-abilities.mjs', ANSWERS)],
    ['no typed addresses in the library', tool('check-no-typed-addresses.mjs', 'server/NoMercy.Rune')],
    ['no typed addresses in the example', tool('check-no-typed-addresses.mjs', 'examples/shop')],
    ['no typed addresses in the tests', tool('check-no-typed-addresses.mjs', 'tests')],
    ['the engine names no component', tool('check-engine-is-generic.mjs', 'server/NoMercy.Rune')],
    ['the engine uses no product terms', tool('check-purity.mjs')],
    ['the purity rules reject product terms', tool('check-purity.test.mjs')],
    ['the generated types are current', tool('check-generated-types.mjs')],
    ['the web client', tool('check-web-client.mjs')],
    ['the kotlin client', tool('check-kotlin-client.mjs')],
];

const failed = [];
for (const [name, [command, args]] of STEPS) {
    const done = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8' });
    const lines = ((done.stdout ?? '') + (done.stderr ?? '')).trim().split(/\r?\n/);
    if (done.status === 0) {
        console.log(`PASS  ${name}: ${lines.at(-1).trim()}`);
    } else {
        failed.push(name);
        console.log(`FAIL  ${name}`);
        for (const line of lines.slice(-25)) console.log(`      ${line}`);
    }
}

console.log(`${STEPS.length - failed.length} of ${STEPS.length} checks passed.`);
console.log(failed.length ? 'RESULT: FAIL' : 'RESULT: PASS');
process.exit(failed.length ? 1 : 0);
