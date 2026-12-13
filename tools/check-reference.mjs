// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// The reference pages: prove that a change left every answer the same.
//
// The reference is: the pages in examples/ and tests/ + the answers in reference/answers/ + reference/reference.lock.tsv.
// This script builds the dev server, asks every page again, and compares each answer byte for byte.
//
//   node tools/check-reference.mjs            compare a fresh run with the reference (exit 1 on a difference)
//   node tools/check-reference.mjs --freeze   accept the fresh run as the new reference (only for a wanted
//                                             change of behaviour; a syntax change never needs it)

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const ANSWERS = join(ROOT, 'reference', 'answers');
const LOCK = join(ROOT, 'reference', 'reference.lock.tsv');
const SERVER = join(ROOT, 'apps', 'server');
const PROGRAM = join(SERVER, 'bin', 'Debug', 'net10.0', 'Rune.DevServer.dll');
const HEADER = 'file\tstatus\tmethod\tpath\tclient\tsha256';

// "200 GET /api/v1/home  [screen=tv; input=dpad] -> home.tv.json (23607 chars)"
const REQUEST_LINE = /^(\d{3}) (\S+) (\S+?)(?:  \[(.*)\])? -> (\S+) \(/;

const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const jsonFiles = folder => readdirSync(folder).filter(name => name.endsWith('.json')).sort();

function run(command, args) {
    const done = spawnSync(command, args, { cwd: SERVER, encoding: 'utf8' });
    if (done.status !== 0) {
        console.log((done.stdout ?? '').slice(-3000));
        console.log((done.stderr ?? '').slice(-3000));
        console.log(`FAIL: ${command} ${args.slice(0, 2).join(' ')} stopped with exit code ${done.status}`);
        process.exit(1);
    }
    return done.stdout;
}

// Builds the dev server, asks every page, and returns one row per answer file:
// [status, method, path, client, sha256].
function freshRun(folder) {
    run('dotnet', ['build', 'Rune.DevServer.csproj', '-m:1', '-nodeReuse:false', '-p:UseSharedCompilation=false', '--nologo', '-v', 'q']);
    const log = run('dotnet', [PROGRAM, folder]);

    const requests = new Map();
    for (const line of log.split(/\r?\n/)) {
        const match = REQUEST_LINE.exec(line);
        // A file in a sub folder is a dev server probe, not a reference answer.
        if (match && !match[5].includes('/')) requests.set(match[5], [match[1], match[2], match[3], match[4] ?? '']);
    }

    const rows = new Map();
    for (const name of jsonFiles(folder)) {
        rows.set(name, [...(requests.get(name) ?? ['-', '-', '-', '']), sha256(join(folder, name))]);
    }
    return rows;
}

function readLock() {
    if (!existsSync(LOCK)) {
        console.log(`FAIL: no reference yet (${LOCK}). Run with --freeze once.`);
        process.exit(1);
    }
    const rows = new Map();
    for (const line of readFileSync(LOCK, 'utf8').split('\n').slice(1)) {
        if (!line) continue;
        const cells = line.split('\t');
        rows.set(cells[0], cells.slice(1, 6));
    }
    return rows;
}

function firstDifference(oldFile, newFile) {
    const oldLines = readFileSync(oldFile, 'utf8').split('\n');
    const newLines = readFileSync(newFile, 'utf8').split('\n');
    for (let index = 0; index < Math.min(oldLines.length, newLines.length); index++) {
        if (oldLines[index] !== newLines[index]) {
            return `line ${index + 1}: was '${oldLines[index].trim().slice(0, 90)}', is '${newLines[index].trim().slice(0, 90)}'`;
        }
    }
    return `line count: was ${oldLines.length}, is ${newLines.length}`;
}

const sameRequest = (one, other) => one.slice(0, 4).join('\t') === other.slice(0, 4).join('\t');

function main() {
    const freeze = process.argv.includes('--freeze');
    const folder = mkdtempSync(join(tmpdir(), 'rune-reference-'));
    try {
        const rows = freshRun(folder);

        if (freeze) {
            for (const name of rows.keys()) copyFileSync(join(folder, name), join(ANSWERS, name));
            for (const stale of jsonFiles(ANSWERS).filter(name => !rows.has(name))) {
                console.log(`NOT IN THE RUN (left in place, look at it): reference/answers/${stale}`);
            }
            const lock = [HEADER, ...[...rows].map(([name, row]) => [name, ...row].join('\t'))];
            writeFileSync(LOCK, lock.join('\n') + '\n');
            console.log(`FROZEN: ${rows.size} answers -> ${LOCK}`);
            return 0;
        }

        const reference = readLock();
        const problems = [];
        const different = new Set();

        for (const [name, locked] of reference) {
            const saved = join(ANSWERS, name);
            const before = problems.length;
            if (!existsSync(saved)) {
                problems.push(`REFERENCE FILE GONE   ${name}`);
            } else if (sha256(saved) !== locked[4]) {
                problems.push(`REFERENCE EDITED      ${name}: reference/answers/${name} is not the frozen file`);
            }
            const fresh = rows.get(name);
            if (!fresh) {
                problems.push(`ANSWER GONE           ${name}: ${locked[1]} ${locked[2]} gave no file`);
            } else if (!sameRequest(fresh, locked)) {
                problems.push(`REQUEST CHANGED       ${name}: was ${locked.slice(0, 4).join(' ')}, is ${fresh.slice(0, 4).join(' ')}`);
            } else if (fresh[4] !== locked[4]) {
                const where = existsSync(saved) ? firstDifference(saved, join(folder, name)) : 'no saved file to compare';
                problems.push(`ANSWER CHANGED        ${name}: ${where}`);
            }
            if (problems.length > before) different.add(name);
        }

        for (const name of rows.keys()) {
            if (!reference.has(name)) problems.push(`NEW ANSWER            ${name}: not in the reference`);
        }

        for (const problem of problems) console.log(problem);
        console.log(`${reference.size - different.size} of ${reference.size} reference answers are the same, byte for byte.`);
        console.log(problems.length ? 'RESULT: FAIL' : 'RESULT: PASS');
        return problems.length ? 1 : 0;
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
}

process.exit(main());
