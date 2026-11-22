// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, it } from 'vitest';
import {
  parseRune,
  readContract,
  readPage,
  readSlot,
  readWriteAnswer,
  RuneContractError,
  RuneReadError,
  type ReadComponent,
  type RuneJson,
} from '../src/index.ts';
import { referenceContract } from './support.ts';

const contract = referenceContract();
const emptyState = { component: 'NMEmptyState', props: { title: 'Nothing here' } };
const navItem = { component: 'NMNavItem', props: {
  icon: 'home',
  link: '/home',
  title: 'Home',
} };
const slotOf = (...components: RuneJson[]): RuneJson => ({
  key: ['x'],
  link: '/x',
  components,
});
const usableOf = (component: ReadComponent | undefined): boolean | undefined =>
  component?.known
    ? component.usable
    : undefined;

describe('readSlot', () => {
  it('reads a good slot with no problems', () => {
    const result = readSlot(slotOf(emptyState, navItem), contract);

    expect(result.problems).toEqual([]);
    expect(result.value.components.map((item) => item.component)).toEqual(['NMEmptyState', 'NMNavItem']);
  });

  it('keeps an unknown component, reports unknownComponent once, and reads its neighbours', () => {
    const nope = { component: 'NMNope', props: { anything: 1 } };
    const result = readSlot(slotOf(emptyState, nope, navItem), contract);

    expect(result.problems).toEqual([
      {
        kind: 'unknownComponent',
        path: '$.components[1]',
        message: expect.stringContaining('NMNope'),
      },
    ]);

    const [first, second, third] = result.value.components;

    expect(second).toEqual({
      component: 'NMNope',
      props: { anything: 1 },
      known: false,
    });

    expect([usableOf(first), usableOf(third)]).toEqual([true, true]);
  });

  it('keeps an unknown field, reports unknownField, and stays usable', () => {
    const newer = { component: 'NMEmptyState', props: { title: 'Nothing', newerField: 7 } };
    const result = readSlot(slotOf(newer), contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['unknownField', '$.components[0].props.newerField']]);

    const [component] = result.value.components;

    expect(component?.props).toEqual({ title: 'Nothing', newerField: 7 });
    expect(usableOf(component)).toBe(true);
  });

  it('reports badField with the path for a missing required field and marks only that component', () => {
    const noLink = { component: 'NMNavItem', props: { icon: 'home', title: 'Home' } };
    const result = readSlot(slotOf(emptyState, noLink, navItem), contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['badField', '$.components[1].props.link']]);

    expect(result.value.components.map(usableOf)).toEqual([true, false, true]);
  });

  it('reports badField for a wrong type', () => {
    const wrong = { component: 'NMNavItem', props: {
      icon: 'home',
      link: 5,
      title: 'Home',
    } };
    const result = readSlot(slotOf(wrong), contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['badField', '$.components[0].props.link']]);
  });

  it('tells an integer from a fraction by how the number is written', () => {
    const write = (badge: string): string =>
      `{"key":["x"],"link":"/x","components":[{"component":"NMNavItem","props":{"icon":"i","link":"/l","title":"t","badge":${badge}}}]}`;

    const parse = (badge: string): RuneJson => parseRune(write(badge));
    const integer = readSlot(parse('7'), contract);
    const fraction = readSlot(parse('7.0'), contract);

    expect(integer.problems).toEqual([]);

    expect(fraction.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['badField', '$.components[0].props.badge']]);

    expect(usableOf(fraction.value.components[0])).toBe(false);
  });

  it('reads children at any depth: an unknown grandchild leaves the parent and neighbours usable', () => {
    const nope = { component: 'NMNope', props: {} };
    const grid = { component: 'NMGrid', props: { items: [navItem, { component: 'NMList', props: { items: [nope, navItem] } }] } };
    const result = readSlot(slotOf(grid, emptyState), contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['unknownComponent', '$.components[0].props.items[1].props.items[0]']]);

    expect(result.value.components.map(usableOf)).toEqual([true, true]);
  });

  it('accepts: the contract names the children a parent takes', () => {
    expect(contract.components.TestGroup?.fields.items?.accepts).toEqual(['TestInput', 'TestTile']);
    expect(contract.components.NMGrid?.fields.items?.accepts).toBeUndefined();
  });

  it('accepts: a child the parent does not take is reported as badChild with its path, kept, and the parent stays usable', () => {
    const input = { component: 'TestInput', props: { title: 'Name' } };
    const group = { component: 'TestGroup', props: { items: [input, navItem] } };
    const result = readSlot(slotOf(group, emptyState), contract);

    expect(result.problems).toEqual([
      {
        kind: 'badChild',
        path: '$.components[0].props.items[1]',
        message: expect.stringContaining('NMNavItem'),
      },
    ]);

    const [parent, other] = result.value.components;
    const kept = parent?.props.items;

    expect(Array.isArray(kept) && kept.length).toBe(2);
    expect([usableOf(parent), usableOf(other)]).toEqual([true, true]);
  });

  it('accepts: a child the parent takes gives no problem', () => {
    const input = { component: 'TestInput', props: { title: 'Name' } };

    expect(readSlot(slotOf({ component: 'TestGroup', props: { items: [input] } }), contract).problems).toEqual([]);
  });

  it('marks a bad child unusable and keeps the parent usable', () => {
    const grid = { component: 'NMGrid', props: { items: [{ component: 'NMNavItem', props: {} }] } };
    const result = readSlot(slotOf(grid), contract);

    expect(result.problems.map((problem) => problem.path).sort()).toEqual([
      '$.components[0].props.items[0].props.icon',
      '$.components[0].props.items[0].props.link',
      '$.components[0].props.items[0].props.title',
    ]);

    const [parent] = result.value.components;

    expect(usableOf(parent)).toBe(true);
  });

  it('throws only when the top level is not a slot', () => {
    expect(() => readSlot([], contract)).toThrow(RuneReadError);
    expect(() => readSlot({ key: [] }, contract)).toThrow(RuneReadError);
  });
});

describe('readPage and readWriteAnswer', () => {
  it('reads a page and finds a planted problem in a slot', () => {
    const page = { key: ['p'], slots: [slotOf(emptyState), slotOf({ component: 'NMNope', props: {} })] };
    const result = readPage(page, contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['unknownComponent', '$.slots[1].components[0]']]);

    expect(result.value.slots).toHaveLength(2);
  });

  it('throws only when the top level is not a page', () => {
    expect(() => readPage('text', contract)).toThrow(RuneReadError);
    expect(() => readPage({ key: [] }, contract)).toThrow(RuneReadError);
  });

  it('reads a write answer and reports a wrong field', () => {
    expect(readWriteAnswer({ status: 'ok', message: { key: 'Done' } }, contract).problems).toEqual([]);
    const wrong = readWriteAnswer({ status: 'ok', change: { updated: 'tv/1' } }, contract);

    expect(wrong.problems.map((problem) => [problem.kind, problem.path])).toEqual([['badField', '$.change.updated']]);
    expect(() => readWriteAnswer({ message: 'x' }, contract)).toThrow(RuneReadError);
  });
});

const emptyShape = { fields: {} };
const minimalContract = {
  version: 1,
  engineShapes: [],
  envelope: emptyShape,
  base: {
    props: {},
    shapes: {},
    fieldTypes: [],
  },
  components: {},
  shapes: {
    PageAnswer: emptyShape,
    PageSlot: emptyShape,
    WriteAnswer: emptyShape,
  },
};

describe('readContract', () => {
  it('reads the reference contract file', () => {
    expect(Object.keys(contract.components)).toContain('NMCard');
  });

  it('throws a RuneContractError with the path on a wrong form', () => {
    const contractWith = (type: string): RuneJson => ({
      ...minimalContract,
      components: { Box: { fields: { title: { type } } } },
    });

    expect(readContract(contractWith('string')).version).toBe(1);
    expect(() => readContract([])).toThrow(RuneContractError);
    expect(() => readContract({ version: 'one' })).toThrow('$.version');
    expect(() => readContract(contractWith('Nope'))).toThrow('$.components.Box.fields.title.type');
    expect(() => readContract(contractWith('list<Nope>'))).toThrow(RuneContractError);
  });

  it('names the path when the lists the generator needs are missing', () => {
    const { version, envelope, base, components, shapes } = minimalContract;
    const noEngineShapes = {
      version,
      envelope,
      base,
      components,
      shapes,
    };
    const noFieldTypes = {
      ...minimalContract,
      base: { props: {}, shapes: {} },
    };

    expect(() => readContract(noEngineShapes)).toThrow('$.engineShapes');
    expect(() => readContract(noFieldTypes)).toThrow('$.base.fieldTypes');
    expect(contract.engineShapes).toContain('FieldRule');
  });
});
