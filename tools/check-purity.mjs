// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Usage: node check-purity.mjs [repo folder]   (default: this repo)
// Check tracked text for product dependencies, fixed user ID types, and private addresses.

import { execFile } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const CHECKS = new Set([
    'tools/check-purity.mjs',
    'tools/check-purity.test.mjs',
    'tools/check-engine-is-generic.mjs',
]);
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|jar|zip|keystore)$/i;

const PUBLISHER_IDENTITIES = [
    {
        reason: 'copyright notices in source and the license',
        pattern: /(?<=Copyright \(c\) |Copyright \d{4} )NoMercy Entertainment\b/g,
    },
    {
        reason: 'publisher metadata in the npm and NuGet packages',
        pattern: /(?<="author": "|<Authors>)NoMercy Entertainment(?="|<\/Authors>)/g,
    },
    { reason: 'C# namespace, project names, and NuGet package ID', pattern: /\bNoMercy\.Rune\b/g },
    {
        reason: 'Kotlin package namespace and Maven group',
        pattern: /\btv(?:\.nomercy\.rune|\/nomercy\/rune)\b|'tv', 'nomercy', 'rune'/g,
    },
    {
        reason: 'published npm packages and the source export condition',
        pattern: /@nomercy-entertainment\/(?:rune(?:-vue)?|source)(?![\w-])/g,
    },
    {
        reason: 'npm identity of the strict TypeScript toolchain',
        pattern: /@nomercy-entertainment\/strict-typescript(?![\w-])/g,
    },
    {
        reason: 'source repository address and trusted publishing repository name',
        pattern: /https:\/\/github\.com\/NoMercy-Entertainment\/nomercy-rune(?![\w-])|\bnomercy-rune(?=, nuget-publish\.yml)/g,
    },
    {
        reason: 'NuGet publisher tag',
        pattern: /(?<=<PackageTags>server-driven-ui;sdui;aspnetcore;ui;rune;)nomercy(?=<\/PackageTags>)/g,
    },
    {
        reason: 'GitHub Actions identity of the JDK setup dependency',
        pattern: /\bNoMercy-CI-Mirrors\/jdk@v21\b/g,
    },
];

const CONTRACT = 'server/NoMercy.Rune/Contract/Contract.cs';
const ACTION = 'server/NoMercy.Rune/Actions/UiAction.cs';
const SERVER_ACTION_TEST = 'server/NoMercy.Rune.Tests/ClientRunActionsTests.cs';
const KOTLIN = 'clients/kotlin/core/src';
const KOTLIN_ACTION_TEST = `${KOTLIN}/jvmTest/kotlin/tv/nomercy/rune/ClientActionsTest.kt`;
const COMPATIBILITY_TERMS = [
    {
        reason: 'public source type exposed by the manifest and both generated clients',
        pattern: /\bMediaSource\b/g,
        files: [
            CONTRACT, ACTION, SERVER_ACTION_TEST, KOTLIN_ACTION_TEST,
            'reference/answers/rune-contract.json',
            'clients/web/core/src/wire.ts',
            `${KOTLIN}/commonMain/kotlin/tv/nomercy/rune/Wire.kt`,
        ],
    },
    {
        reason: 'action kind emitted by the server and registered by the host',
        pattern: /["']play["']/g,
        files: [
            CONTRACT, ACTION, SERVER_ACTION_TEST, KOTLIN_ACTION_TEST,
            'clients/web/core/test/clientActions.test.ts',
        ],
    },
    {
        reason: 'public screen enum member parsed from the device header',
        pattern: /^\s*Cast(?=,)/g,
        files: ['server/NoMercy.Rune/Pages/ClientInfo.cs'],
    },
    {
        reason: 'shared wire fixture used by the engine and the kit event tests',
        pattern: /\bNMDataTable\b/g,
        files: [
            'reference/fixtures/dashboard.table-action.json',
            'clients/web/vue/test/events.test.ts',
            'clients/kotlin/compose/src/jvmTest/kotlin/tv/nomercy/rune/compose/EventsTest.kt',
        ],
    },
];

const PRODUCT_BRANDS = [/no[-_ ]?mercy/i, /\b(?:NM[A-Z]|Nm[A-Z]|NM-)/];
const PRODUCT_LITERALS = [
    /["'\x60{/]\s*(?:librar(?:y|ies)|show|cast|play)(?=["'\x60}/])/i,
    /\bscreen\s*=\s*cast\b|\bScreen\.Cast\b|^\s*Cast,|\{librar(?:y|ies)\}/i,
    /\/home\/continue\b|\bRemoveContinue\b/,
    /\/tv\/(?:\d|\{)/i,
];
const PRODUCT_WORDS = [
    /\b(?:movies?|films?|episodes?|seasons?|albums?|artists?|playlists?|tracks?|songs?|music|videos?)\b/i,
    /\b(?:media|anime|posters?|backdrops?|genres?|subtitles?|trailers?|playback|streaming|optical)\b/i,
    /\b(?:you *tube|tmdb|im *db|f *fmpeg|netflix|spotify|hdr)\b/i,
    /\b(?:watch *part(?:y|ies)|watch *lists?|watch *(?:history|progress)|continue *watching)\b/i,
    /\b(?:tv *shows?|deleted shows?|radio stations?|streaming services?)\b/i,
    /\b(?:cast (?:receivers?|devices?)|age ratings?|picture in picture|play now|the matrix)\b/i,
    /\b(?:librar(?:y|ies) (?:items?|controllers?|pages?|scans?)|add (?:a )?librar(?:y|ies))\b/i,
];
const INDEPENDENCE_RULES = [
    { name: 'a Guid as the user id', pattern: /\b(ToUser|Account)\(Guid\b|\bGuid\??\s+userId\b/ },
    {
        name: 'a private network address',
        pattern: /\b(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/,
    },
];

function productWords(line) {
    const words = line
        .replaceAll(/\bmedia types?\b|@media\b|\/media\/gradle\.icns/gi, ' ')
        .replaceAll(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .replaceAll(/([a-z\d])([A-Z])/g, '$1 $2')
        .replaceAll(/[_-]+/g, ' ');

    return PRODUCT_WORDS.some((pattern) => pattern.test(words));
}

export function purityError(file, line) {
    const withoutIdentity = PUBLISHER_IDENTITIES.reduce(
        (text, { pattern }) => text.replaceAll(pattern, ' '),
        line,
    );
    const remaining = COMPATIBILITY_TERMS.filter(({ files }) => files.includes(file)).reduce(
        (text, { pattern }) => text.replaceAll(pattern, ' '),
        withoutIdentity,
    );

    if (PRODUCT_BRANDS.some((pattern) => pattern.test(remaining))) return 'a product name';
    if (PRODUCT_LITERALS.some((pattern) => pattern.test(remaining)) || productWords(remaining)) {
        return 'a product word';
    }

    return INDEPENDENCE_RULES.find(({ pattern }) => pattern.test(line))?.name;
}

async function check(root) {
    const { stdout } = await promisify(execFile)('git', ['-C', root, 'ls-files', '-z'], {
        encoding: 'utf8',
        timeout: 10_000,
    });
    const files = stdout.split('\0').filter((file) => file && !CHECKS.has(file) && !BINARY.test(file));
    const failures = [];
    const failedFiles = new Set();

    for (const file of files) {
        const lines = readFileSync(join(root, file), 'utf8').split(/\r\n|\r|\n/);
        for (const [index, line] of lines.entries()) {
            const error = purityError(file, line);
            if (!error) continue;

            failedFiles.add(file);
            failures.push(`${file}:${index + 1}: ${error}: ${line.trim().slice(0, 120)}`);
        }
    }

    console.log(`files: ${files.length}; failures: ${failures.length} in ${failedFiles.size} files`);
    for (const failure of failures) console.log('FAIL ' + failure);
    process.exitCode = failures.length ? 1 : 0;
}

const scriptFile = fileURLToPath(import.meta.url);
if (process.argv[1] && realpathSync(process.argv[1]) === scriptFile) {
    await check(process.argv[2] ?? dirname(dirname(scriptFile)));
}
