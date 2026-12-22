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
import { openContract, readAnswerFile, referenceContract } from './support.ts';

const contract = referenceContract();
const open = openContract();
const emptyState = { component: 'ShopInput', props: { title: 'Nothing here' } };
const navItem = { component: 'ProductTile', props: {
  price: '5.50',
  shows: 'product/1',
  title: 'Lamp',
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
    expect(result.value.components.map((item) => item.component)).toEqual(['ShopInput', 'ProductTile']);
  });

  it('keeps an unknown component, reports unknownComponent once, and reads its neighbours', () => {
    const nope = { component: 'Nope', props: { anything: 1 } };
    const result = readSlot(slotOf(emptyState, nope, navItem), contract);

    expect(result.problems).toEqual([
      {
        kind: 'unknownComponent',
        path: '$.components[1]',
        message: expect.stringContaining('Nope'),
      },
    ]);

    const [first, second, third] = result.value.components;

    expect(second).toEqual({
      component: 'Nope',
      props: { anything: 1 },
      known: false,
    });

    expect([usableOf(first), usableOf(third)]).toEqual([true, true]);
  });

  it('keeps an unknown field, reports unknownField, and stays usable', () => {
    const newer = { component: 'ShopInput', props: { title: 'Nothing', newerField: 7 } };
    const result = readSlot(slotOf(newer), contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['unknownField', '$.components[0].props.newerField']]);

    const [component] = result.value.components;

    expect(component?.props).toEqual({ title: 'Nothing', newerField: 7 });
    expect(usableOf(component)).toBe(true);
  });

  it('reports badField with the path for a missing required field and marks only that component', () => {
    const noTitle = { component: 'ProductTile', props: { price: '5.50' } };
    const result = readSlot(slotOf(emptyState, noTitle, navItem), contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['badField', '$.components[1].props.title']]);

    expect(result.value.components.map(usableOf)).toEqual([true, false, true]);
  });

  it('reports badField for a wrong type', () => {
    const wrong = { component: 'ProductTile', props: {
      price: 5,
      title: 'Lamp',
    } };
    const result = readSlot(slotOf(wrong), contract);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['badField', '$.components[0].props.price']]);
  });

  it('tells an integer from a fraction by how the number is written', () => {
    const write = (maxLength: string): string =>
      `{"key":["x"],"link":"/x","components":[{"component":"ShopInput","props":{"title":"t","field":{"name":"x","maxLength":${maxLength}}}}]}`;

    const parse = (maxLength: string): RuneJson => parseRune(write(maxLength));
    const integer = readSlot(parse('7'), contract);
    const fraction = readSlot(parse('7.0'), contract);

    expect(integer.problems).toEqual([]);

    expect(fraction.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['badField', '$.components[0].props.field.maxLength']]);

    expect(usableOf(fraction.value.components[0])).toBe(false);
  });

  it('reads children at any depth: an unknown grandchild leaves the parent and neighbours usable', () => {
    const nope = { component: 'Nope', props: {} };
    const grid = { component: 'Box', props: { items: [navItem, { component: 'Box', props: { items: [nope, navItem] } }] } };
    const result = readSlot(slotOf(grid, emptyState), open);

    expect(result.problems.map((problem) => [problem.kind, problem.path]))
      .toEqual([['unknownComponent', '$.components[0].props.items[1].props.items[0]']]);

    expect(result.value.components.map(usableOf)).toEqual([true, true]);
  });

  it('accepts: the contract names the children a parent takes', () => {
    expect(contract.components.TestGroup?.fields.items?.accepts).toEqual(['TestInput', 'TestTile']);
    expect(open.components.Box?.fields.items?.accepts).toBeUndefined();
  });

  it('accepts: a child the parent does not take is reported as badChild with its path, kept, and the parent stays usable', () => {
    const input = { component: 'TestInput', props: { title: 'Name' } };
    const group = { component: 'TestGroup', props: { items: [input, navItem] } };
    const result = readSlot(slotOf(group, emptyState), contract);

    expect(result.problems).toEqual([
      {
        kind: 'badChild',
        path: '$.components[0].props.items[1]',
        message: expect.stringContaining('ProductTile'),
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
    const row = { component: 'ShopRow', props: { items: [{ component: 'ProductTile', props: { price: 5 } }] } };
    const result = readSlot(slotOf(row), contract);

    expect(result.problems.map((problem) => problem.path).sort()).toEqual([
      '$.components[0].props.items[0].props.price',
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
    const page = { key: ['p'], slots: [slotOf(emptyState), slotOf({ component: 'Nope', props: {} })] };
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
    const wrong = readWriteAnswer({ status: 'ok', change: { updated: 'product/1' } }, contract);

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
    expect(Object.keys(contract.components)).toContain('ProductTile');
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

  it('reads an enum shape of values and checks a field against it', () => {
    const raw = readAnswerFile('rune-contract.json') as {
      components: Record<string, RuneJson>;
      shapes: Record<string, RuneJson>;
    };
    const withKind = readContract({
      ...raw,
      components: { ...raw.components, Box: { fields: { kind: { type: 'Kind' } } } },
      shapes: { ...raw.shapes, Kind: { values: ['small', 'large'] } },
    });
    const slotWith = (kind: string): RuneJson => slotOf({ component: 'Box', props: { kind } });
    const problems = (kind: string): string[] =>
      readSlot(slotWith(kind), withKind).problems.map((problem) => problem.path);

    expect(problems('small')).toEqual([]);
    expect(problems('huge')).toEqual(['$.components[0].props.kind']);
  });

  describe('a newer server', () => {
    const raw = readAnswerFile('rune-contract.json') as {
      components: Record<string, RuneJson>;
      shapes: Record<string, RuneJson>;
    };
    const newer = readContract({
      ...raw,
      components: {
        ...raw.components,
        Box: {
          fields: {
            kind: { type: 'Kind' },
            kinds: { type: 'list<Kind>' },
            options: { type: 'list<FieldOption>' },
            note: { type: 'string' },
            need: { type: 'string', required: true },
          },
        },
      },
      shapes: { ...raw.shapes, Kind: { values: ['small', 'large'] } },
    });
    const boxOf = (props: Record<string, RuneJson>): RuneJson =>
      slotOf({ component: 'Box', props: { need: 'x', ...props } });

    const read = (props: Record<string, RuneJson>) => {
      const result = readSlot(boxOf(props), newer);
      const [component] = result.value.components;

      return {
        paths: result.problems.map((problem) => problem.path),
        usable: usableOf(component),
        props: component?.props,
      };
    };

    it('keeps an unknown enum word, reports it and stays usable', () => {
      const result = read({ kind: 'huge', kinds: ['large', 'huge'] });

      expect(result.paths).toEqual(['$.components[0].props.kind', '$.components[0].props.kinds[1]']);
      expect(result.usable).toBe(true);
      expect(result.props).toMatchObject({ kind: 'huge', kinds: ['large', 'huge'] });
    });

    it('leaves a list entry that does not fit out and keeps the rest', () => {
      const result = read({ options: [{ label: 'A', value: 'a' }, { label: 'B' }, 7, { label: 'C', value: 'c' }] });

      expect(result.paths).toEqual(['$.components[0].props.options[1].value', '$.components[0].props.options[2]']);
      expect(result.usable).toBe(true);
      expect(result.props?.options).toEqual([{ label: 'A', value: 'a' }, { label: 'C', value: 'c' }]);
    });

    it('counts a null on a field that is not required as absent', () => {
      const option = {
        label: 'A',
        value: 'a',
        disabled: null,
      };
      const result = read({ note: null, options: [option] });

      expect(result.paths).toEqual([]);
      expect(result.usable).toBe(true);
      expect(result.props).not.toHaveProperty('note');
    });

    it('never drops a slot of a page, whatever is wrong inside it', () => {
      const divider = { component: 'ShopInput', props: { title: 'ok' } };
      const second = {
        key: ['b'],
        link: '/b',
        components: [divider],
      };
      const firstOf = (extra: Record<string, RuneJson>): RuneJson => ({
        key: ['a'],
        link: '/a',
        ...extra,
      });
      const linksAndCounts = (first: Record<string, RuneJson>): string[] =>
        (readPage({ key: ['p'], slots: [firstOf(first), second] }, contract).value.slots)
          .map((slot) => `${slot.link}(${slot.components.length})`);

      expect(linksAndCounts({ components: [divider, 7] })).toEqual(['/a(2)', '/b(1)']);
      expect(linksAndCounts({ plugin: 5, components: [divider] })).toEqual(['/a(1)', '/b(1)']);
      expect(linksAndCounts({ update: [{ when: 'x' }, { when: 5 }], components: [divider] })).toEqual(['/a(1)', '/b(1)']);
    });

    it('stays strict on the component itself: a missing or null required prop is unusable', () => {
      const missing = readSlot(slotOf({ component: 'Box', props: {} }), newer);
      const nulled = read({ need: null });

      expect(usableOf(missing.value.components[0])).toBe(false);
      expect(nulled.usable).toBe(false);
      expect(read({ note: 5 }).usable).toBe(false);
    });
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
