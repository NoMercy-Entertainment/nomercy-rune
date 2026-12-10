// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseRune, readContract, type Contract, type RuneJson } from '../src/index.ts';

export const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
export const ANSWERS = `${REPO}reference/answers/`;

export const readAnswerFile = (name: string): RuneJson => parseRune(readFileSync(`${ANSWERS}${name}`, 'utf8'));

export const referenceContract = (): Contract => readContract(readAnswerFile('rune-contract.json'));

// The reference contract plus Box: a plain container whose items take any component, to nest at any depth.
export const openContract = (): Contract => {
  const raw = readAnswerFile('rune-contract.json') as { components: Record<string, RuneJson> };

  return readContract({ ...raw, components: { ...raw.components, Box: { fields: { items: { type: 'list<component>' } } } } });
};
