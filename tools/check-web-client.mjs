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
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

// Time is passed in. A test never sleeps (setTimeout, or a sleep helper called with a number), and the sources
// start no timer of their own: the one default page timer is the single line of the Vue layer that has one.
const DEFAULT_TIMER = /window\.setTimeout\(handler, ms\)/;

function sourceFiles(dir) {
    if (!existsSync(dir)) return [];

    return readdirSync(dir, { withFileTypes: true, recursive: true })
        .filter(entry => entry.isFile() && /\.(ts|mts|js|mjs|vue)$/.test(entry.name))
        .map(entry => join(entry.parentPath, entry.name));
}

function realTimers() {
    const found = [];
    const scan = (dirs, pattern, allowed) => {
        for (const dir of dirs) {
            for (const file of sourceFiles(join(WEB, ...dir))) {
                readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, index) => {
                    if (pattern.test(line) && !(allowed?.test(line) ?? false)) {
                        found.push(`${file}:${index + 1}: ${line.trim()}`);
                    }
                });
            }
        }
    };

    scan([['vue', 'test'], ['core', 'test']], /setTimeout\(|\bwait\(\s*\d/);
    scan([['vue', 'src'], ['core', 'src']], /setTimeout\(|(?<!clock\.)setInterval\(|requestAnimationFrame\(/, DEFAULT_TIMER);

    return found;
}

const timers = realTimers();
if (timers.length > 0) fail('real timers: ' + timers.length, timers.join('\n'));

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

console.log(`real timers: ${timers.length}`);
console.log(`checks pass; ${counts.join('; ')}`);
