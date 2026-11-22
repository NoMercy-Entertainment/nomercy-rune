// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readPage, readSlot, readWriteAnswer, type Contract, type Problem, type RuneJson } from '../src/index.ts';
import { ANSWERS, readAnswerFile, referenceContract } from './support.ts';

type Outcome = 'page' | 'slot' | 'write answer' | 'skipped';

interface Rule {
  readonly says: string;
  readonly has: string;
  readonly outcome: Outcome;
}

// The first rule whose top-level key the file has decides. A file that fits no rule fails the test.
const RULES = [
  {
    says: 'an OpenAPI document has "openapi"',
    has: 'openapi',
    outcome: 'skipped',
  },
  {
    says: 'the contract file has "shapes"',
    has: 'shapes',
    outcome: 'skipped',
  },
  {
    says: 'a translation table has "texts"',
    has: 'texts',
    outcome: 'skipped',
  },
  {
    says: 'a page has "slots"',
    has: 'slots',
    outcome: 'page',
  },
  {
    says: 'a write answer has "status"',
    has: 'status',
    outcome: 'write answer',
  },
  {
    says: 'a slot has "components"',
    has: 'components',
    outcome: 'slot',
  },
] as const satisfies readonly Rule[];

function decide(json: unknown): Rule | undefined {
  const keys = typeof json === 'object' && json !== null
    ? Object.keys(json)
    : [];

  return RULES.find((rule) => keys.includes(rule.has));
}

function problemsOf(outcome: Outcome, json: RuneJson, contract: Contract) {
  if (outcome === 'page')
    return readPage(json, contract).problems;

  if (outcome === 'slot')
    return readSlot(json, contract).problems;

  if (outcome === 'write answer')
    return readWriteAnswer(json, contract).problems;

  return [] as const satisfies readonly Problem[];
}

describe('every saved answer of the repo is read', () => {
  const contract = referenceContract();
  const files = readdirSync(ANSWERS).filter((name) => name.endsWith('.json')).sort();

  it('puts every file under one rule', () => {
    const unruled = files.filter((name) => decide(readAnswerFile(name)) === undefined);

    expect(unruled).toEqual([]);
  });

  it('gives 0 problems for each page, slot and write answer', () => {
    const counts: Record<Outcome, string[]> = {
      page: [],
      slot: [],
      'write answer': [],
      skipped: [],
    };
    const found: string[] = [];

    for (const name of files) {
      const json = readAnswerFile(name);
      const rule = decide(json);

      if (rule === undefined) continue;

      counts[rule.outcome].push(name);

      for (const problem of problemsOf(rule.outcome, json, contract)) {
        found.push(`${name} ${problem.kind} ${problem.path} ${problem.message}`);
      }
    }

    const skipped = counts.skipped.map((name) => `${name} (${decide(readAnswerFile(name))?.says})`);

    console.log(`read: ${counts.page.length} pages, ${counts.slot.length} slots, ` +
      `${counts['write answer'].length} write answers; skipped: ${skipped.join('; ')}; problems: ${found.length}`);

    expect(found).toEqual([]);
    expect(counts.page.length + counts.slot.length + counts['write answer'].length).toBeGreaterThan(40);
  });
});
