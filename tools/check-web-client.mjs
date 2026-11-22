// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The web client (clients/web/core) and its Vue layer (clients/web/vue) pass their own checks and tests.
//
// Usage: node check-web-client.mjs
//
// Installs the packages first only when node_modules is missing. Then runs
// "npm run check" and "npm test" in each. The Vue tests run in a real Chromium: "npx playwright install chromium"
// runs before them and does nothing when the browser is there. The last line is the test counts of the test runner.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = join(dirname(dirname(fileURLToPath(import.meta.url))), 'clients', 'web');
const isWindows = process.platform === 'win32';

function npm(cwd, ...args) {
    const done = spawnSync('npm', args, { cwd, encoding: 'utf8', shell: isWindows });
    return { ok: done.status === 0, output: ((done.stdout ?? '') + (done.stderr ?? '')).trim() };
}

function npx(cwd, ...args) {
    const done = spawnSync('npx', args, { cwd, encoding: 'utf8', shell: isWindows });
    return { ok: done.status === 0, output: ((done.stdout ?? '') + (done.stderr ?? '')).trim() };
}

function fail(step, output) {
    console.log(output.split(/\r?\n/).slice(-30).join('\n'));
    console.log(`FAIL ${step}`);
    process.exit(1);
}

// The Vue layer takes the core package by "file:../core", so core is checked first.
const counts = [];
for (const name of ['core', 'vue']) {
    const cwd = join(WEB, name);

    if (!existsSync(join(cwd, 'node_modules'))) {
        const install = npm(cwd, 'ci');
        if (!install.ok) fail(`${name}: npm ci`, install.output);
    }

    if (name === 'vue') {
        const browser = npx(cwd, 'playwright', 'install', 'chromium');
        if (!browser.ok) fail('vue: npx playwright install chromium', browser.output);
    }

    const check = npm(cwd, 'run', 'check');
    if (!check.ok) fail(`${name}: npm run check`, check.output);

    const test = npm(cwd, 'test');
    if (!test.ok) fail(`${name}: npm test`, test.output);

    const count = test.output.split(/\r?\n/).find(line => /^\s*Tests\s/.test(line));
    counts.push(`${name}: ${count?.trim() ?? 'no test count line'}`);
}

console.log(`checks pass; ${counts.join('; ')}`);
