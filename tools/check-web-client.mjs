// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The web client (clients/web/core) passes its own checks and tests.
//
// Usage: node check-web-client.mjs
//
// Installs the packages first only when node_modules is missing. Then runs
// "npm run check" and "npm test". The last line is the test count of the test runner.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CORE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'clients', 'web', 'core');
const isWindows = process.platform === 'win32';

function npm(...args) {
    const done = spawnSync('npm', args, { cwd: CORE, encoding: 'utf8', shell: isWindows });
    return { ok: done.status === 0, output: ((done.stdout ?? '') + (done.stderr ?? '')).trim() };
}

function fail(step, output) {
    console.log(output.split(/\r?\n/).slice(-30).join('\n'));
    console.log(`FAIL ${step}`);
    process.exit(1);
}

if (!existsSync(join(CORE, 'node_modules'))) {
    const install = npm('ci');
    if (!install.ok) fail('npm ci', install.output);
}

const check = npm('run', 'check');
if (!check.ok) fail('npm run check', check.output);

const test = npm('test');
if (!test.ok) fail('npm test', test.output);

const count = test.output.split(/\r?\n/).find(line => /^\s*Tests\s/.test(line));
console.log(`checks pass; ${count?.trim() ?? 'no test count line'}`);
