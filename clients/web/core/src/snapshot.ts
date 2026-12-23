// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { appendProps, withLoadedParts } from './listParts.ts';
import type { ProblemDetails } from './problem.ts';
import type { ProblemKind, ReadPage, ReadProblem, ReadResult, ReadSlot } from './read.ts';
import { rewriteSlot, slotHolds } from './rewrite.ts';
import type { Change } from './wire.ts';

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
  page?.slots.find((slot) => slotHolds(slot, (props) =>
    props.id === componentId))?.link;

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

// A slot loads again when it lost its last component, shows an updated thing, or listens to changed data.
function mustReload(before: ReadSlot, after: ReadSlot, { updated = [], changed = [] }: Change) {
  if (after !== before && after.components.length === 0)
    return true;

  return updated.some((shows) => slotHolds(after, (props) =>
    props.shows === shows)) ||
    changed.some((data) => hasChangedRule(after, data));
}

/** The page after a change, and the links of the slots the caller has to load again, in page order. */
export function withChange(page: ReadPage, change: Change) {
  const slots = page.slots.map((slot) => withoutRemoved(slot, change.removed));
  const slotsToReload = slots
    .filter((slot, index) => mustReload(page.slots[index] ?? slot, slot, change))
    .map((slot) => slot.link);

  return {
    page: slots.some((slot, index) => slot !== page.slots[index])
      ? { ...page, slots }
      : page,
    slotsToReload,
  };
}
