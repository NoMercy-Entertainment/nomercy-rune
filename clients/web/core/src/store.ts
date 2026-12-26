// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { Contract } from './contract.ts';
import type { RuneJson } from './json.ts';
import type { ProblemDetails } from './problem.ts';
import { readPage, readSlot } from './read.ts';
import {
  failedState,
  NO_PAGE,
  slotLinkIn,
  withChange,
  withEmptySlot,
  withFreshComponents,
  withFreshSlot,
  withNextPart,
  withPage,
  withSlotState,
  type PageSnapshot,
  type RuneProblem,
} from './snapshot.ts';
import type { Change } from './wire.ts';
import { createWordTable, type WordTable } from './words.ts';

export type { LoadState, PageSnapshot, RuneProblem, RuntimeProblemKind } from './snapshot.ts';

// One component that is asked alone: the slot it is in, and its own address.
export interface ComponentAddress {
  readonly link: string;
  readonly target: string;
}

// What the caller has to load again, in page order. A slot in the first list has nothing in the second.
export interface ChangeResult {
  readonly slotsToReload: readonly string[];
  readonly componentsToReload: readonly ComponentAddress[];
}

export interface PageStore {
  // The words the pages and writes brought. They outlive a page: a message can show after it.
  readonly words: WordTable;
  getSnapshot: () => PageSnapshot;
  subscribe: (listener: (snapshot: PageSnapshot) => void) => () => void;
  setPage: (json: RuneJson) => void;
  // False when the page has no slot with this link. A list keeps the next parts it had loaded.
  replaceSlot: (json: RuneJson) => boolean;
  // The slot has nothing to show: it stays on the page, empty, for its next update. False when the page has no slot with this link.
  emptySlot: (link: string) => boolean;
  // The components of one address, as the answer has them. Without an answer they go. False when the page has no such slot.
  replaceComponents: (address: ComponentAddress, json?: RuneJson) => boolean;
  // Adds the items of the next part of a list. False when nothing was there to add to.
  appendNext: (componentId: string, json: RuneJson) => boolean;
  applyChange: (change: Change) => ChangeResult;
  // Another page is asked for and there is no answer to show: the page before goes.
  dropPage: () => void;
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

// The one snapshot there is now, and who hears of the next one.
function createSnapshotHolder() {
  let snapshot: PageSnapshot = NO_PAGE;
  const listeners = new Set<(snapshot: PageSnapshot) => void>();

  return {
    get: () => snapshot,

    subscribe: (listener: (snapshot: PageSnapshot) => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },

    // False when there is no next snapshot: nothing changed.
    publish: (next: PageSnapshot | undefined): boolean => {
      if (next === undefined)
        return false;

      snapshot = next;

      for (const listener of [...listeners]) {
        listener(snapshot);
      }

      return true;
    },
  };
}

type SnapshotHolder = ReturnType<typeof createSnapshotHolder>;

const NOTHING_SENT = { value: { components: [] }, problems: [] };

// What the server sends: a page, a slot, some components of it, the next part of a list.
function createAnswerSteps(
  contract: Contract,
  { get, publish }: SnapshotHolder,
  words: WordTable,
) {
  return {
    setPage(json) {
      const read = readPage(json, contract);

      // First the words: no view draws the page without them.
      words.take(read.value.words);
      publish(withPage(read));
    },

    replaceSlot(json) {
      const read = readSlot(json, contract);
      const next = withFreshSlot(get(), read);

      return publish(next);
    },

    replaceComponents({ link, target }: ComponentAddress, json?: RuneJson) {
      const read = json === undefined
        ? NOTHING_SENT
        : readSlot(json, contract);
      const next = withFreshComponents(get(), link, target, read);

      return publish(next);
    },

    appendNext(componentId, json) {
      const read = readSlot(json, contract);
      const next = withNextPart(get(), componentId, read);

      return publish(next);
    },
  } as const satisfies Pick<
    PageStore,
    'setPage' | 'replaceSlot' | 'replaceComponents' | 'appendNext'
  >;
}

// What went wrong: the page, a slot, or something a view cannot show.
function createProblemSteps({ get, publish }: SnapshotHolder) {
  return {
    dropPage: () => void publish(NO_PAGE),

    markPageFailed: (message: string, retry: () => void, problem?: ProblemDetails) =>
      void publish({ ...get(), state: failedState(message, retry, problem) }),

    markSlotFailed(link: string, message: string, retry: () => void, problem?: ProblemDetails) {
      const state = failedState(message, retry, problem);
      const next = withSlotState(get(), link, state);

      publish(next);
    },

    addProblem: (problem) => void publish({ ...get(), problems: [...get().problems, problem] }),
  } as const satisfies Pick<
    PageStore,
    'dropPage' | 'markPageFailed' | 'markSlotFailed' | 'addProblem'
  >;
}

export function createPageStore(contract: Contract) {
  const holder = createSnapshotHolder();
  const { get, subscribe, publish } = holder;
  const words = createWordTable();

  return {
    words,
    ...createAnswerSteps(contract, holder, words),
    ...createProblemSteps(holder),
    getSnapshot: get,
    subscribe,

    emptySlot(link) {
      const next = withEmptySlot(get(), link);

      return publish(next);
    },

    applyChange(change) {
      const before = get().page;

      if (before === undefined)
        return { slotsToReload: [], componentsToReload: [] };

      const { page, ...toReload } = withChange(before, change);

      if (page !== before) {
        publish({ ...get(), page });
      }

      return toReload;
    },

    slotLinkOf: (componentId) => slotLinkIn(get(), componentId),
  } as const satisfies PageStore;
}
