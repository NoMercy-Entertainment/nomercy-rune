// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// No address is typed by hand. An address is written once, in a route label:
// [Page("...")], [Route("...")], [Slot("...")], [HttpGet("...")] and the other verb labels.
// Everything else asks that place: PageLink.Of<T>(), ApiLink.To<T>(), ApiLink.Call<T>(), LinkTo<T>().
//
// Usage: node check-no-typed-addresses.mjs <folder with C# files>
//
// A line fails when it holds a text that starts with "/" followed by a letter or "{", outside a route label
// and outside a comment. A picture path of test data ("/logo-...", "/poster-...") is allowed by its file ending.
// Prints the counts and every failure. Exit code 1 on a failure.

import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const root = process.argv[2];
const ADDRESS = /\$?"\/[A-Za-z{][^"]*"/g;
const LABEL = /\[(?:[A-Za-z]+,\s*)*(?:Page|Route|Slot|Http[A-Za-z]+)\(/;
const PICTURE = /\.(?:png|jpg|svg|webp)"$/;
// The one place that knows the prefix every route has.
const ALLOWED = new Set(['PageEngine.cs "/api/v{version:apiVersion}"']);

const files = readdirSync(root, { recursive: true })
    .map(name => name.replaceAll('\\', '/'))
    .filter(name => name.endsWith('.cs') && !name.split('/').includes('obj') && !name.split('/').includes('bin'))
    .sort();
let labels = 0;
const failures = [];

for (const file of files) {
    const lines = readFileSync(join(root, file), 'utf8').split(/\r\n|\r|\n/);
    lines.forEach((line, index) => {
        const isComment = line.trimStart().startsWith('//') || line.includes(' // ');
        const code = isComment ? line.split('//')[0] : line;
        if (LABEL.test(code)) {
            labels += 1;
            return;
        }
        for (const text of code.match(ADDRESS) || []) {
            if (PICTURE.test(text) || ALLOWED.has(`${basename(file)} ${text}`)) continue;
            failures.push(`${relative(root, join(root, file))}:${index + 1}: ${text}`);
        }
    });
}

console.log(`files: ${files.length}; route labels: ${labels}; typed addresses: ${failures.length}`);
for (const failure of failures) console.log('FAIL ' + failure);
process.exit(failures.length ? 1 : 0);
