// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { Contract } from './contract.ts';
import { isList, type JsonValue, type RuneJson } from './json.ts';
import type { ProblemDetails } from './problem.ts';
import {
  readPage,
  readSlot,
  type ProblemKind,
  type ReadProblem,
  type ReadPage,
  type ReadSlot,
} from './read.ts';
import { rewriteSlot, slotHolds, type Props } from './rewrite.ts';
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

export interface ChangeResult {
  // The links of the slots the caller has to load again, in page order.
  readonly slotsToReload: readonly string[];
}

export interface PageStore {
  getSnapshot: () => PageSnapshot;
  subscribe: (listener: (snapshot: PageSnapshot) => void) => () => void;
  setPage: (json: RuneJson) => void;
  // False when the page has no slot with this link.
  replaceSlot: (json: RuneJson) => boolean;
  // The slot has nothing to show: it stays on the page, empty, for its next update. False when the page has no slot with this link.
  emptySlot: (link: string) => boolean;
  // Adds the items of the next part of a list. False when nothing was there to add to.
  appendNext: (componentId: string, json: RuneJson) => boolean;
  applyChange: (change: Change) => ChangeResult;
  markPageFailed: (message: string, retry: () => void, problem?: ProblemDetails) => void;
  markSlotFailed: (
    link: string,
    message: string,
    retry: () => void,
    problem?: ProblemDetails,
  ) => void;
  addProblem: (problem: RuneProblem) => void;
  slotLinkOf: (componentId: string) => string | undefined;
}

const READY = { status: 'ready' } as const satisfies LoadState;

const failedState = (message: string, retry: () => void, problem: ProblemDetails | undefined) => ({
  status: 'failed',
  message,
  retry,
  ...(problem?.detail === undefined
    ? {}
    : { detail: problem.detail }),
  ...(problem?.traceId === undefined
    ? {}
    : { traceId: problem.traceId }),
}) as const satisfies LoadState;

// The page with this slot empty: it stays on the page, ready for its next update.
// Undefined when the page has no slot with this link.
const withEmptySlot = (snapshot: PageSnapshot, link: string): PageSnapshot | undefined => {
  const { page } = snapshot;

  if (page === undefined || !page.slots.some((slot) => slot.link === link))
    return undefined;

  return {
    ...snapshot,
    page: { ...page, slots: page.slots.map((slot) =>
      slot.link === link
        ? { ...slot, components: [] }
        : slot) },
    slots: { ...snapshot.slots, [link]: READY },
    problems: snapshot.problems.filter((problem) => !problem.path.startsWith(`${link}:`)),
  };
};

const hasChangedRule = (slot: ReadSlot, data: string): boolean =>
  slot.update?.some((rule) => rule.when === 'changed' && rule.data === data) ?? false;

const slotProblems = (link: string, problems: readonly ReadProblem[]): RuneProblem[] =>
  problems.map((problem) => ({ ...problem, path: `${link}:${problem.path}` }));

const isComponentList = (value: JsonValue | undefined): value is readonly JsonValue[] =>
  isList(value) && value.length > 0 && value.every((item) =>
    typeof item === 'object' && item !== null && !isList(item) && typeof item.component === 'string');

// The target's props with the next part added to each list of components. `next` is the new part's own.
function appendProps(target: Props, incoming: Props): Props {
  const entries = Object.entries(target)
    .filter(([name]) => name !== 'next')
    .map(([name, value]) => {
      const more = incoming[name];

      return [
        name,
        isComponentList(value) && isComponentList(more)
          ? value.concat(more)
          : value,
      ] as const;
    });
  const { next } = incoming;

  return Object.fromEntries(typeof next === 'string'
    ? [...entries, ['next', next]]
    : entries);
}

export function createPageStore(contract: Contract) {
  let snapshot: PageSnapshot = {
    page: undefined,
    state: READY,
    slots: {},
    problems: [],
  };

  const listeners = new Set<(snapshot: PageSnapshot) => void>();

  const publish = (next: PageSnapshot): void => {
    snapshot = next;

    for (const listener of [...listeners]) {
      listener(snapshot);
    }
  };

  const withSlots = (
    page: ReadPage,
    slots: readonly ReadSlot[],
    problems: readonly RuneProblem[],
  ) => {
    publish({
      ...snapshot,
      page: { ...page, slots },
      problems,
    });
  };

  const slotLinkOf = (componentId: string): string | undefined =>
    snapshot.page?.slots.find((slot) => slotHolds(slot, (props) =>
      props.id === componentId))?.link;

  return {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },

    setPage(json) {
      const read = readPage(json, contract);

      publish({
        page: read.value,
        state: READY,
        slots: Object.fromEntries(read.value.slots.map((slot) => [slot.link, READY])),
        problems: read.problems,
      });
    },

    replaceSlot(json) {
      const { page } = snapshot;
      const read = readSlot(json, contract);
      const { link } = read.value;

      if (page === undefined || !page.slots.some((slot) => slot.link === link))
        return false;

      const kept = snapshot.problems.filter((problem) => !problem.path.startsWith(`${link}:`));
      const problems = kept.concat(slotProblems(link, read.problems));

      publish({
        ...snapshot,
        page: { ...page, slots: page.slots.map((slot) =>
          slot.link === link
            ? read.value
            : slot) },
        slots: { ...snapshot.slots, [link]: READY },
        problems,
      });

      return true;
    },

    emptySlot(link) {
      const next = withEmptySlot(snapshot, link);

      if (next !== undefined) {
        publish(next);
      }

      return next !== undefined;
    },

    appendNext(componentId, json) {
      const { page } = snapshot;
      const read = readSlot(json, contract);
      const incoming = read.value.components.find((item) => item.props.id === componentId);
      const link = slotLinkOf(componentId);

      if (page === undefined || incoming === undefined || link === undefined)
        return false;

      const slots = page.slots.map((slot) =>
        slot.link === link
          ? rewriteSlot(slot, (props) =>
              props.id === componentId
                ? appendProps(props, incoming.props)
                : null)
          : slot);

      publish({
        ...snapshot,
        page: { ...page, slots },
        slots: { ...snapshot.slots, [link]: READY },
        problems: snapshot.problems.concat(slotProblems(link, read.problems)),
      });

      return true;
    },

    applyChange(change) {
      const { page } = snapshot;

      if (page === undefined)
        return { slotsToReload: [] };

      const reload = new Set<string>();
      let slots = page.slots;

      // removed: one thing is gone (Contract.cs:126-128). With a data name, only slots that listen to it.
      for (const removed of change.removed ?? []) {
        slots = slots.map((slot) => {
          if (removed.data !== undefined && !hasChangedRule(slot, removed.data))
            return slot;

          const next = rewriteSlot(slot, (props) =>
            props.shows === removed.shows
              ? undefined
              : null);

          // The slot lost its last component: it loads again, one time (Contract.cs:127-128).
          if (next !== slot && next.components.length === 0) {
            reload.add(slot.link);
          }

          return next;
        });
      }

      // updated: every slot that shows the thing loads again (Contract.cs:129-131).
      for (const shows of change.updated ?? []) {
        for (const slot of slots) {
          if (slotHolds(slot, (props) =>
            props.shows === shows)) {
            reload.add(slot.link);
          }
        }
      }

      // changed: every slot with that "changed" rule loads again (Contract.cs:132-133).
      for (const data of change.changed ?? []) {
        for (const slot of slots) {
          if (hasChangedRule(slot, data)) {
            reload.add(slot.link);
          }
        }
      }

      if (slots.some((slot, index) => slot !== page.slots[index])) {
        withSlots(page, slots, snapshot.problems);
      }

      return { slotsToReload: slots.map((slot) => slot.link).filter((link) => reload.has(link)) };
    },

    markPageFailed(message: string, retry: () => void, problem?: ProblemDetails) {
      publish({ ...snapshot, state: failedState(message, retry, problem) });
    },

    markSlotFailed(link: string, message: string, retry: () => void, problem?: ProblemDetails) {
      const state = failedState(message, retry, problem);

      publish({ ...snapshot, slots: { ...snapshot.slots, [link]: state } });
    },

    addProblem(problem) {
      publish({ ...snapshot, problems: [...snapshot.problems, problem] });
    },

    slotLinkOf,
  } as const satisfies PageStore;
}
