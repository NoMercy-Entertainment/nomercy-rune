// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it } from 'vitest';
import { baseProps, wireShapes } from '../src/index.ts';
import { referenceContract } from './support.ts';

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

  it('Text: its fields are the ones the contract describes', () => {
    expect(contract.shapes.Text).toEqual({
      fields: { key: { type: 'string', required: true }, values: { type: 'any' } },
    });
  });

  it('the shapes the contract names as the engine\'s are exactly the shapes the package holds', () => {
    expect(contract.engineShapes).toEqual([...Object.keys(wireShapes), 'Text'].sort());
  });

  it('the contract describes one component on the wire', () => {
    expect(contract.envelope).toEqual({
      fields: { component: { type: 'string', required: true }, props: { type: 'map<any>', required: true } },
    });
  });

  it('field.minDate: the first date, time or dateTime is a text on the wire', () => {
    expect(wireShapes.FieldRule.fields.minDate).toEqual({ type: 'string' });
  });

  it('field.maxDate: the last date, time or dateTime is a text on the wire', () => {
    expect(wireShapes.FieldRule.fields.maxDate).toEqual({ type: 'string' });
  });

  it('the contract lists every field type', () => {
    expect(contract.base.fieldTypes).toHaveLength(16);
    expect(contract.base.fieldTypes).toContain('dateTime');
  });
});
