import { parseRune, readContract, type RuneJson } from '@nomercy-entertainment/rune';
import { userEvent } from 'vitest/browser';
import { vi, afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { createRegistry } from '../src/registry.ts';
import { mountRune, type MountedRune } from '../src/testing.ts';
import tableText from '../../../../reference/fixtures/dashboard.table-action.json?raw';
import contractText from '../../../../reference/answers/rune-contract.json?raw';
import { pageOf, recorder, translate } from './support.ts';

const ACTIONS = '/api/v1/pages/dashboard/devices/actions';
const ROW = 'device_00000000-0000-4000-8000-000000000001';

// The contract of the test server, with the data table of the kit added: the page of the fixture uses it.
const tableContract = readContract((() => {
  const base = JSON.parse(contractText);

  base.components.NMDataTable = { fields: {
    id: { type: 'string' },
    columns: { type: 'any' },
    rows: { type: 'any' },
    rowActions: { type: 'any' },
    on: { type: 'map<ActionData>' },
  } };

  return parseRune(JSON.stringify(base));
})());

// A table with no look: a press on its button emits the events a kit table emits.
const Table = defineComponent((_props: { props: object }, { emit }) => () =>
  h('div', [
    h('button', { id: 'remove', onClick: () => emit('action', { rowId: ROW, action: 'remove-one' }) }),
    h('button', { id: 'move', onClick: () => emit('action', {
      rowId: ROW,
      action: 'move',
      value: '2',
    }) }),
    h('button', { id: 'sort', onClick: () => emit('sort', { key: 'name' }) }),
  ]), { props: ['props'], emits: ['action', 'sort'] });

async function mountTable(answer: RuneJson = parseRune(tableText)) {
  const registry = createRegistry();
  const { transport, requests, bodies } = recorder({ [`POST ${ACTIONS}`]: { status: 200, json: { status: 'ok' } } });

  registry.register('NMDataTable', Table);

  const rune = await mountRune({
    answer: pageOf(answer),
    contract: tableContract,
    registry,
    transport,
    translate,
  });

  mounted.push(rune);

  return {
    ...rune,
    requests,
    bodies,
  };
}

const mounted: MountedRune[] = [];

afterEach(() => {
  for (const rune of mounted.splice(0)) {
    rune.wrapper.unmount();
  }
});

describe('an event of a component with a key in its on map', () => {
  it('on.action: the event runs the request and sends its payload as the body', async () => {
    const page = await mountTable();

    await userEvent.click(document.getElementById('remove')!);

    await vi.waitFor(() => {
      expect(page.requests).toEqual([{ method: 'POST', url: ACTIONS }]);
    });

    expect(page.bodies).toEqual([{ rowId: ROW, action: 'remove-one' }]);
  });

  it('on.action: the value of the payload reaches the body', async () => {
    const page = await mountTable();

    await userEvent.click(document.getElementById('move')!);

    await vi.waitFor(() => {
      expect(page.bodies).toEqual([{
        rowId: ROW,
        action: 'move',
        value: '2',
      }]);
    });
  });

  it('an event with no key in the on map does nothing', async () => {
    const page = await mountTable();

    // Events run in order: when the later press has sent its request, the earlier one has sent all it will send.
    await userEvent.click(document.getElementById('sort')!);
    await userEvent.click(document.getElementById('move')!);
    await vi.waitFor(() => expect(page.bodies).toHaveLength(1));

    expect(page.requests).toHaveLength(1);

    expect(page.bodies).toEqual([{
      rowId: ROW,
      action: 'move',
      value: '2',
    }]);
  });
});
