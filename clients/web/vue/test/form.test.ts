import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  element,
  mountPage,
  named,
  pageOf,
  slots,
  unmountAll,
  wait,
  withProps,
  type Json,
  type Page,
} from './support.ts';

const GROUP = '/abilities/fields#TestGroup';
const SEND = {
  kind: 'request',
  method: 'POST',
  target: '/music/playlists',
} as const;
const OK = { 'POST /music/playlists': { status: 200, json: { status: 'ok' } } } as const;

afterEach(unmountAll);

const form = (): HTMLFormElement => {
  const found = document.querySelector('form');

  if (found === null)
    throw new Error('no form');

  return found;
};

async function mountForm(change: (answer: Json) => Json = (answer) => answer): Promise<Page> {
  const answer = change(withProps(slots.fields, GROUP, { on: { submit: SEND } }));

  return mountPage(pageOf(answer), OK);
}

const sentBodies = (page: Page): Json[] =>
  page.bodies.filter((_body, index) => page.requests[index]?.url === '/music/playlists')
    .filter((body): body is Json => body !== undefined);

const fieldId = (suffix: string): string => `${GROUP}/TestInput${suffix}`;

describe('the form scope', () => {
  it('form: a valid submit sends the values of the fields, by name, as the body', async () => {
    const page = await mountForm();

    await userEvent.fill(named('name'), 'Road trip');
    form().requestSubmit();

    await vi.waitFor(() => {
      expect(sentBodies(page)).toHaveLength(1);
    });

    expect(sentBodies(page)[0]).toMatchObject({
      name: 'Road trip',
      count: 3,
      day: '2026-01-15',
      enabled: true,
      pick: ['a'],
      volume: 5,
      notes: 'First line',
    });
  });

  it('form: the types of the values: a list for multiple, a boolean, a number, nothing for an empty optional field', async () => {
    const page = await mountForm();

    form().requestSubmit();

    await vi.waitFor(() => {
      expect(sentBodies(page)).toHaveLength(1);
    });

    const [body] = sentBodies(page);

    expect(body).toMatchObject({
      pick: ['a'],
      enabled: true,
      count: 3,
      volume: 5,
    });

    expect(body).not.toHaveProperty('secret');
    expect(body).not.toHaveProperty('upload');
  });

  it('form: a toggle that is off is sent as false', async () => {
    const page = await mountForm();

    await userEvent.click(named('enabled'));
    form().requestSubmit();

    await vi.waitFor(() => {
      expect(sentBodies(page)).toHaveLength(1);
    });

    expect(sentBodies(page)[0]).toMatchObject({ enabled: false });
  });

  it('form: a field that is disabled, and a field with no name, are left out', async () => {
    const disabled = { a11y: { label: 'Count', disabled: true } };
    const nameless = { field: { value: 'no-name-value', type: 'text' } };

    const change = (answer: Json): Json => {
      const first = withProps(answer, fieldId('~2'), disabled);

      return withProps(first, fieldId('~3'), nameless);
    };

    const page = await mountForm(change);

    form().requestSubmit();

    await vi.waitFor(() => {
      expect(sentBodies(page)).toHaveLength(1);
    });

    const [body] = sentBodies(page);

    expect(body).not.toHaveProperty('count');
    expect(Object.values(body ?? {})).not.toContain('no-name-value');
    expect(body).toMatchObject({ name: 'Road' });
  });

  it('form: a field that is not valid sends nothing, marks every wrong field, and focuses the first', async () => {
    const page = await mountForm();

    await userEvent.fill(named('count'), '99');
    await userEvent.fill(named('name'), '');
    form().requestSubmit();
    await wait(100);

    expect(sentBodies(page)).toEqual([]);
    expect(named('name').getAttribute('aria-invalid')).toBe('true');
    expect(named('count').getAttribute('aria-invalid')).toBe('true');
    expect(named('day').getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(named('name'));
  });

  it('form: while the request runs a second submit is ignored and the form is busy', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const answer = withProps(slots.fields, GROUP, { on: { submit: SEND } });
    const page = await mountPage(pageOf(answer), {
      'POST /music/playlists': {
        status: 200,
        json: { status: 'ok' },
        gate,
      },
    });

    form().requestSubmit();

    await vi.waitFor(() => {
      expect(form().hasAttribute('data-busy')).toBe(true);
    });

    form().requestSubmit();
    await wait(50);

    expect(sentBodies(page)).toHaveLength(1);

    release();

    await vi.waitFor(() => {
      expect(form().hasAttribute('data-busy')).toBe(false);
    });

    form().requestSubmit();

    await vi.waitFor(() => {
      expect(sentBodies(page)).toHaveLength(2);
    });
  });

  it('form: Enter in a single-line field sends the form', async () => {
    const page = await mountForm();

    await userEvent.click(named('name'));
    await userEvent.keyboard('{Enter}');

    await vi.waitFor(() => {
      expect(sentBodies(page)).toHaveLength(1);
    });
  });

  it('form: Enter in a longText field does not send the form', async () => {
    const page = await mountForm();

    await userEvent.click(named('notes'));
    await userEvent.keyboard('{Enter}');
    await wait(100);

    expect(sentBodies(page)).toEqual([]);
    expect((named('notes') as HTMLTextAreaElement).value).toContain('\n');
  });

  it('form: two forms keep their own fields, and a field with no form stands alone', async () => {
    const input = (id: string, name: string, value: string): Json => ({
      component: 'TestInput',
      props: {
        id,
        title: name,
        field: {
          name,
          value,
          type: 'text',
        },
      },
    });
    const group = (id: string, target: string, items: Json[]): Json => ({
      component: 'TestGroup',
      props: {
        id,
        title: id,
        on: { submit: {
          kind: 'request',
          method: 'POST',
          target,
        } },
        items,
      },
    });
    const slot: Json = {
      key: ['two'],
      link: '/two',
      components: [
        group('/two#one', '/one', [input('/two#x', 'x', '1')]),
        group('/two#other', '/other', [input('/two#y', 'y', '2')]),
        input('/two#alone', 'alone', '3'),
      ],
    };
    const ok = { status: 200, json: { status: 'ok' } } as const;
    const page = await mountPage(pageOf(slot), { 'POST /one': ok, 'POST /other': ok });

    element('/two#x').focus();
    await userEvent.keyboard('{Enter}');

    await vi.waitFor(() => {
      expect(page.requests.map((request) => request.url)).toEqual(['/one']);
    });

    expect(page.bodies.at(-1)).toEqual({ x: '1' });

    element('/two#y').focus();
    await userEvent.keyboard('{Enter}');

    await vi.waitFor(() => {
      expect(page.requests.map((request) => request.url)).toEqual(['/one', '/other']);
    });

    expect(page.bodies.at(-1)).toEqual({ y: '2' });

    await userEvent.fill(element('/two#alone'), 'typed');
    await userEvent.keyboard('{Enter}');
    await wait(50);

    expect(page.requests).toHaveLength(2);
  });
});
