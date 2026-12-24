// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { appendProps, keepLoadedParts, withLoadedParts } from './listParts.ts';
import type { ProblemDetails } from './problem.ts';
import type { ProblemKind, ReadPage, ReadProblem, ReadResult, ReadSlot } from './read.ts';
import { propsIn, rewriteSlot } from './rewrite.ts';
import type { Change } from './wire.ts';

// A change of more things than this in one slot asks the slot one time, and not every component.
const COMPONENT_LOADS_PER_SLOT = 4;

export type RuntimeProblemKind = 'unknownAction' | 'noConfirmHandler';

export interface RuneProblem {
  readonly kind: ProblemKind | RuntimeProblemKind;
  readonly path: string;
  readonly message: string;
}

export type LoadState =
  | { readonly status: 'ready' } |
  {
    readonly status: 'failed';
    // The title of the problem, or what the transport said.
    readonly message: string;
    // What the server answered, as 404; left out when it gave no answer.
    readonly httpStatus?: number;
    // The detail and the trace id of the problem: a view can show them to the user and to support.
    readonly detail?: string;
    readonly traceId?: string;
    readonly retry: () => void;
  };

export interface PageSnapshot {
  readonly page: ReadPage | undefined;
  // Of the page itself: a failed page keeps the old content in `page`.
  readonly state: LoadState;
  // The state of each slot, by link.
  readonly slots: Readonly<Record<string, LoadState>>;
  readonly problems: readonly RuneProblem[];
}

const READY = { status: 'ready' } as const satisfies LoadState;

export const NO_PAGE = {
  page: undefined,
  state: READY,
  slots: {},
  problems: [],
} as const satisfies PageSnapshot;

export const failedState = (
  message: string,
  retry: () => void,
  problem: ProblemDetails | undefined,
) => ({
  status: 'failed',
  message,
  retry,
  ...(problem === undefined
    ? {}
    : { httpStatus: problem.status }),
  ...(problem?.detail === undefined
    ? {}
    : { detail: problem.detail }),
  ...(problem?.traceId === undefined
    ? {}
    : { traceId: problem.traceId }),
}) as const satisfies LoadState;

export const withPage = ({ value, problems }: ReadResult<ReadPage>) => ({
  page: value,
  state: READY,
  slots: Object.fromEntries(value.slots.map((slot) => [slot.link, READY])),
  problems,
}) as const satisfies PageSnapshot;

export const slotLinkIn = ({ page }: PageSnapshot, componentId: string): string | undefined =>
  page?.slots.find((slot) => propsIn(slot, (props) =>
    props.id === componentId).length > 0)?.link;

const slotProblems = (link: string, problems: readonly ReadProblem[]): RuneProblem[] =>
  problems.map((problem) => ({ ...problem, path: `${link}:${problem.path}` }));

const problemsOutside = (link: string, problems: readonly RuneProblem[]): RuneProblem[] =>
  problems.filter((problem) => !problem.path.startsWith(`${link}:`));

// The page with this one slot changed and ready. Undefined when the page has no slot with this link.
function withSlot(
  snapshot: PageSnapshot,
  link: string,
  change: (slot: ReadSlot) => ReadSlot,
): PageSnapshot | undefined {
  const { page } = snapshot;

  if (page === undefined || !page.slots.some((slot) => slot.link === link))
    return undefined;

  return {
    ...snapshot,
    page: { ...page, slots: page.slots.map((slot) =>
      slot.link === link
        ? change(slot)
        : slot) },
    slots: { ...snapshot.slots, [link]: READY },
  };
}

export function withFreshSlot(snapshot: PageSnapshot, { value, problems }: ReadResult<ReadSlot>) {
  const { link } = value;
  const next = withSlot(snapshot, link, (slot) =>
    withLoadedParts(slot, value));

  return next && {
    ...next,
    problems: problemsOutside(link, next.problems).concat(slotProblems(link, problems)),
  };
}

// The slot stays on the page, empty, ready for its next update.
export function withEmptySlot(snapshot: PageSnapshot, link: string) {
  const next = withSlot(snapshot, link, (slot) => ({ ...slot, components: [] }));

  return next && { ...next, problems: problemsOutside(link, next.problems) };
}

/** The page with the components of this address as the server sends them now. Those it no longer sends go. */
export function withFreshComponents(
  snapshot: PageSnapshot,
  link: string,
  target: string,
  { value, problems }: ReadResult<Pick<ReadSlot, 'components'>>,
) {
  const fresh = new Map(value.components.map(({ props }) => [props.id, props] as const));

  const next = withSlot(snapshot, link, (slot) =>
    rewriteSlot(slot, (props) => {
      if (props.target !== target)
        return null;

      const incoming = fresh.get(props.id);

      return incoming && keepLoadedParts(props, incoming);
    }));

  return next && { ...next, problems: next.problems.concat(slotProblems(link, problems)) };
}

export function withNextPart(
  snapshot: PageSnapshot,
  componentId: string,
  { value, problems }: ReadResult<ReadSlot>,
) {
  const incoming = value.components.find(({ props }) => props.id === componentId);
  const link = slotLinkIn(snapshot, componentId);

  if (incoming === undefined || link === undefined)
    return undefined;

  const next = withSlot(snapshot, link, (slot) =>
    rewriteSlot(slot, (props) =>
      props.id === componentId
        ? appendProps(props, incoming.props)
        : null));

  return next && { ...next, problems: next.problems.concat(slotProblems(link, problems)) };
}

export const withSlotState = (snapshot: PageSnapshot, link: string, state: LoadState) => ({
  ...snapshot,
  slots: { ...snapshot.slots, [link]: state },
}) as const satisfies PageSnapshot;

const hasChangedRule = (slot: ReadSlot, data: string): boolean =>
  slot.update?.some((rule) => rule.when === 'changed' && rule.data === data) ?? false;

// removed: one thing is gone. With a data name, only slots that listen to it.
const withoutRemoved = (slot: ReadSlot, removals: Change['removed'] = []): ReadSlot =>
  removals.reduce((left, { data, shows }) =>
    data !== undefined && !hasChangedRule(left, data)
      ? left
      : rewriteSlot(left, (props) =>
          props.shows === shows
            ? undefined
            : null), slot);

// The addresses of the components that show an updated thing. Undefined stands for one without an address.
function targetsOf(slot: ReadSlot, updated: Change['updated'] = []) {
  const holders = propsIn(slot, ({ shows }) =>
    updated.some((thing) => thing === shows));

  return [...new Set(holders.map(({ target }) =>
    typeof target === 'string'
      ? target
      : undefined))];
}

// What to load again of one slot: all of it, or only the components that show an updated thing.
function loadsOf(before: ReadSlot, after: ReadSlot, { updated, changed = [] }: Change) {
  const { link } = after;
  const targets = targetsOf(after, updated);
  const lostItsLast = after !== before && after.components.length === 0;
  const cannotAskEach = targets.includes(undefined) || targets.length > COMPONENT_LOADS_PER_SLOT;

  if (lostItsLast || cannotAskEach || changed.some((data) => hasChangedRule(after, data)))
    return { slots: [link], components: [] };

  return {
    slots: [],
    components: targets.flatMap((target) =>
      target === undefined
        ? []
        : [{ link, target }]),
  };
}

/** The page after a change, and what the caller has to load again, in page order. */
export function withChange(page: ReadPage, change: Change) {
  const slots = page.slots.map((slot) => withoutRemoved(slot, change.removed));
  const loads = slots.map((slot, index) => loadsOf(page.slots[index] ?? slot, slot, change));

  return {
    page: slots.some((slot, index) => slot !== page.slots[index])
      ? { ...page, slots }
      : page,
    slotsToReload: loads.flatMap((load) => load.slots),
    componentsToReload: loads.flatMap((load) => load.components),
  };
}
