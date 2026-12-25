import { createRuneClient, type Clock, type RuneClient, type Transport } from '@nomercy-entertainment/rune';
import { flushPromises, mount } from '@vue/test-utils';
import { createApp, defineComponent, h, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createRegistry,
  createRune,
  RunePage,
  useRune,
} from '../src/index.ts';
import {
  contract,
  element,
  itemsOf,
  mountPage,
  pageOf,
  slots,
  translate,
  unmountAll,
  withProps,
} from './support.ts';
import { TestGroup, TestTile } from './views.ts';

const FOCUS_ITEM = '/abilities/focus#TestGroup/TestTile:item/';

const stubClock = () => {
  const timers = new Set<number>();
  let next = 1;

  return {
    setInterval: () => {
      next += 1;
      timers.add(next);

      return next;
    },
    clearInterval: (handle) => {
      timers.delete(handle);
    },
    active: () => timers.size,
  } as const satisfies Clock<number> & { readonly active: () => number };
};

interface Setup {
  readonly client: RuneClient;
  readonly clock: ReturnType<typeof stubClock>;
  readonly plugin: ReturnType<typeof createRune>;
  readonly registry: ReturnType<typeof createRegistry>;
}

function setup(transport: Transport) {
  const clock = stubClock();
  const client = createRuneClient({
    transport,
    contract,
    clock,
  });
  const registry = createRegistry();

  registry.register('TestTile', TestTile);
  registry.register('TestGroup', TestGroup);

  return {
    client,
    clock,
    registry,
    plugin: createRune({
      client,
      registry,
      translate,
    }),
  } as const satisfies Setup;
}

afterEach(unmountAll);

describe('the registry and the plugin', () => {
  it('resolves a registered view by its wire name', () => {
    const registry = createRegistry();

    registry.register('TestTile', TestTile);

    expect(registry.resolve('TestTile')).toBe(TestTile);
  });

  it('gives the fallback for a name that is not registered, and a set fallback replaces it', () => {
    const registry = createRegistry();
    const first = registry.resolve('Nothing');

    expect(first).toBeDefined();

    registry.fallback(TestGroup);

    expect(registry.resolve('Nothing')).toBe(TestGroup);
  });

  it('useRune gives a clear error outside the plugin', () => {
    const app = createApp(defineComponent(() => () => h('div')));

    expect(() => app.runWithContext(() => useRune())).toThrow(/createRune/);
  });
});

describe('the page view', () => {
  it('opens its link on mount, shows the loading slot, then draws the page', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { plugin } = setup(async () => {
      await gate;

      return { status: 200, json: pageOf(slots.accessibility) };
    });
    const wrapper = mount(RunePage, {
      props: { link: '/abilities' },
      slots: { loading: () => h('p', { id: 'loading' }, 'wait') },
      global: { plugins: [plugin] },
      attachTo: document.body,
    });

    expect(document.getElementById('loading')).not.toBeNull();

    release();
    await flushPromises();

    expect(document.getElementById('loading')).toBeNull();
    expect(element('/abilities/accessibility#heading').textContent).toBe('Second tile');
    wrapper.unmount();
  });

  it('shows the failed slot with a retry that opens the page again', async () => {
    let answers = 0;
    const { plugin } = setup(async () => {
      answers += 1;

      return answers === 1
        ? { status: 503, json: null }
        : { status: 200, json: pageOf(slots.accessibility) };
    });
    const wrapper = mount(RunePage, {
      props: { link: '/abilities' },
      slots: {
        failed: ({ message, httpStatus, retry }: {
          message: string;
          httpStatus: number | undefined;
          retry: () => void;
        }) =>
          h('button', { id: 'retry', onClick: retry }, `${message} (${httpStatus})`),
      },
      global: { plugins: [plugin] },
      attachTo: document.body,
    });

    await flushPromises();

    expect(document.getElementById('retry')?.textContent).toBe('the server answered 503 (503)');

    document.getElementById('retry')?.click();
    await flushPromises();

    expect(document.getElementById('retry')).toBeNull();
    expect(document.getElementById('/abilities/accessibility#heading')).not.toBeNull();
    wrapper.unmount();
  });

  it('draws nothing of the page before in its place', async () => {
    const { plugin, client } = setup(async () => ({
      status: 200,
      json: pageOf(slots.accessibility),
    }));

    await client.open('/abilities');

    const drawn = vi.fn(() => h('p'));
    const wrapper = mount(RunePage, {
      props: { link: '/other' },
      slots: { default: drawn, loading: () => h('p', { id: 'loading' }, 'wait') },
      global: { plugins: [plugin] },
      attachTo: document.body,
    });

    await nextTick();

    expect(drawn).not.toHaveBeenCalled();
    expect(document.getElementById('loading')).not.toBeNull();

    await flushPromises();

    expect(drawn).toHaveBeenCalled();
    wrapper.unmount();
  });

  it('asks each slot once: the fresh page has them all, also those of a pageLoad rule', async () => {
    const asked: string[] = [];
    const { plugin } = setup(async ({ url }) => {
      asked.push(url);

      return {
        status: 200,
        json: pageOf({
          key: ['card'],
          link: '/card',
          update: [{ when: 'pageLoad' }],
          components: [],
        }),
      };
    });
    const wrapper = mount(RunePage, {
      props: { link: '/abilities' },
      global: { plugins: [plugin] },
      attachTo: document.body,
    });

    await flushPromises();

    expect(asked).toEqual(['/abilities']);
    wrapper.unmount();
  });

  it('closes the client on unmount', async () => {
    const { plugin, client, clock } = setup(async () => ({
      status: 200,
      json: pageOf({
        key: ['timer'],
        link: '/timer',
        update: [{ when: 'interval', intervalMs: 1000 }],
        components: [],
      }),
    }));
    const close = vi.spyOn(client, 'close');
    const wrapper = mount(RunePage, {
      props: { link: '/abilities' },
      global: { plugins: [plugin] },
      attachTo: document.body,
    });

    await flushPromises();

    expect(clock.active()).toBe(1);

    wrapper.unmount();

    expect(close).toHaveBeenCalledOnce();
    expect(clock.active()).toBe(0);
  });
});

describe('the node view', () => {
  it('id: the id of a component is the id of its element', async () => {
    await mountPage(pageOf(slots.accessibility));

    expect(element('/abilities/accessibility#TestTile:item/1').textContent).toBe('First tile');
  });

  it('draws a component that is unknown with the fallback and reports it once', async () => {
    const unknown = { component: 'Nothing', props: { id: '/x#Nothing' } };
    const { plugin, client } = setup(async () => ({
      status: 200,
      json: pageOf({
        key: ['x'],
        link: '/x',
        components: [unknown],
      }),
    }));
    const wrapper = mount(RunePage, {
      props: { link: '/x' },
      global: { plugins: [plugin] },
      attachTo: document.body,
    });

    await flushPromises();

    expect(wrapper.text()).toBe('');

    const problems = client.store.getSnapshot().problems.filter((problem) =>
      problem.message.includes('Nothing'));

    expect(problems.length).toBeGreaterThanOrEqual(1);
    wrapper.unmount();
  });

  it('keeps the component of a list on its id when the list changes', async () => {
    const { client } = await mountPage(pageOf(slots.focus));
    const second = element(`${FOCUS_ITEM}2`);
    const items = itemsOf(slots.focus).reverse();
    const reversed = withProps(slots.focus, '/abilities/focus#TestGroup', { items });

    client.store.replaceSlot(reversed);
    await flushPromises();

    expect(element(`${FOCUS_ITEM}2`)).toBe(second);
    expect(second.previousElementSibling).toBe(element(`${FOCUS_ITEM}3`));
  });
});
