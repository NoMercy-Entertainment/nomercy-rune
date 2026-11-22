// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { baseProps, wireShapes } from '../src/index.ts';
import { REPO, referenceContract } from './support.ts';

const contract = referenceContract();
const baseShapeNames = Object.keys(contract.base.shapes);

describe('the shared wire shapes match the contract file', () => {
  for (const [name, shape] of Object.entries(wireShapes)) {
    it(`${name}: name, required and type of every field`, () => {
      const described = contract.shapes[name];

      expect(described, `the contract describes ${name}`).toBeDefined();
      expect(shape).toEqual(described);
    });
  }

  it('the base shapes are the same description as the shared shapes', () => {
    for (const name of baseShapeNames) {
      expect(contract.base.shapes[name]).toEqual(contract.shapes[name]);
    }
  });

  it('the four abilities are the base props of the contract', () => {
    expect(baseProps).toEqual(contract.base.props);
  });

  it('the shapes the generator imports are exactly the shapes the package holds', async () => {
    const url = pathToFileURL(`${REPO}tools/generate-types.mjs`).href;
    const generator: unknown = await import(url);
    const names = typeof generator === 'object' && generator !== null && 'ENGINE_SHAPES' in generator
      ? generator.ENGINE_SHAPES
      : undefined;

    expect(names).toEqual(Object.keys(wireShapes).sort());
  });
});
