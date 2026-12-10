import type { RuneClient, RuneJson, Text, Transport } from '@nomercy-entertainment/rune';
import { Fraction, parseRune, readContract } from '@nomercy-entertainment/rune';
import { flushPromises } from '@vue/test-utils';
import { nextTick } from 'vue';
import type { Timers } from '../src/plugin.ts';
import { createRegistry } from '../src/registry.ts';
import { mountRune, type MountedRune } from '../src/testing.ts';
import actionsText from '../../../../reference/answers/abilities.actions.json?raw';
import accessibilityText from '../../../../reference/answers/abilities.accessibility.json?raw';
import fieldsText from '../../../../reference/answers/abilities.fields.json?raw';
import focusText from '../../../../reference/answers/abilities.focus.json?raw';
import interactionsText from '../../../../reference/answers/abilities.interactions.json?raw';
import contractText from '../../../../reference/answers/rune-contract.json?raw';
import emptyNameText from '../../../../reference/answers/shop.lists.create.empty-name.answer.json?raw';
import { TestGroup, TestInput, TestTile } from './views.ts';

export const contract = readContract(parseRune(contractText));
export const emptyNameAnswer = parseRune(emptyNameText);

export const slots = {
  actions: parseRune(actionsText),
  accessibility: parseRune(accessibilityText),
  fields: parseRune(fieldsText),
  focus: parseRune(focusText),
  interactions: parseRune(interactionsText),
} as const;

export type Json = RuneJson;

const isObject = (value: unknown): value is { readonly [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// The same answer with new props on the component that has this id.
export function withProps(node: Json, id: string, change: Readonly<Record<string, Json>>): Json {
  if (Array.isArray(node))
    return node.map((item: Json) => withProps(item, id, change));

  if (!isObject(node) || node instanceof Fraction)
    return node;

  const entries = Object.entries(node).map(([name, value]) => [
    name,
    withProps(value, id, change),
  ] as const);
  const copy = Object.fromEntries(entries);
  const { props } = copy;

  return copy.component !== undefined && isObject(props) && props.id === id
    ? { ...copy, props: { ...props, ...change } }
    : copy;
}

// The items of the first component of a slot.
export function itemsOf(slot: Json): Json[] {
  if (!isObject(slot) || !Array.isArray(slot.components))
    return [];

  const [first] = slot.components;

  return isObject(first) && isObject(first.props) && Array.isArray(first.props.items)
    ? [...first.props.items]
    : [];
}

// The slot with only its first components: the rest is closed.
export function firstComponents(slot: Json, count: number): Json {
  if (!isObject(slot) || !Array.isArray(slot.components))
    return slot;

  return { ...slot, components: slot.components.slice(0, count) };
}

// A page answer that holds the slots given.
export const pageOf = (...parts: readonly Json[]): Json => ({
  key: ['test'],
  slots: parts,
});

export interface Recorder {
  readonly transport: Transport;
  readonly requests: { readonly method: string; readonly url: string }[];
  // The body of each request, in the same order as `requests`.
  readonly bodies: (Json | undefined)[];
}

export interface Route {
  readonly status: number;
  readonly json: Json;
  // The answer waits until this promise is done.
  readonly gate?: Promise<void>;
}

// A fake server for the writes a test makes: the answers are by "METHOD url".
export function recorder(routes: Readonly<Record<string, Route>> = {}) {
  const requests: { method: string; url: string }[] = [];
  const bodies: (Json | undefined)[] = [];

  return {
    requests,
    bodies,
    transport: async (request) => {
      requests.push({ method: request.method, url: request.url });
      bodies.push(request.body);

      const route = routes[`${request.method} ${request.url}`];

      await route?.gate;

      return route ?? { status: 404, json: { status: 'error' } };
    },
  } as const satisfies Recorder;
}

export const translate = (text: Text): string =>
  typeof text === 'string'
    ? text
    : `t:${text.key}`;

export interface Page extends MountedRune {
  readonly requests: Recorder['requests'];
  readonly bodies: Recorder['bodies'];
  // The triggers a navigate action was run for, in order: the context of each run names the trigger.
  readonly triggers: string[];
}

let mounted: MountedRune[] = [];

export async function mountPage(
  answer: Json,
  routes: Parameters<typeof recorder>[0] = {},
  prepare: (client: RuneClient) => void = () => undefined,
  timers?: Timers,
): Promise<Page> {
  const registry = createRegistry();
  const { transport, requests, bodies } = recorder(routes);
  const triggers: string[] = [];

  registry.register('TestTile', TestTile);
  registry.register('TestGroup', TestGroup);
  registry.register('TestInput', TestInput);

  const rune = await mountRune({
    answer,
    contract,
    registry,
    transport,
    translate,
    timers,
    setup: (client) => {
      client.onNavigate((_target, context) => {
        triggers.push(String(context.trigger));
      });

      prepare(client);
    },
  });

  mounted.push(rune);

  return {
    ...rune,
    requests,
    bodies,
    triggers,
  };
}

export function unmountAll(): void {
  for (const rune of mounted) {
    rune.wrapper.unmount();
  }

  mounted = [];
  window.scrollTo(0, 0);
}

export function element(id: string): HTMLElement {
  const found = document.getElementById(id);

  if (found === null)
    throw new Error(`no element with the id ${id}`);

  return found;
}

export function named(name: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[name="${name}"]`);

  if (found === null)
    throw new Error(`no element with the name ${name}`);

  return found;
}

// Lets every promise and render that is already under way finish. It waits for no time.
export async function settle(): Promise<void> {
  await flushPromises();
  await nextTick();
  await flushPromises();
}
