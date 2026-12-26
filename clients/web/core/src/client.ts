// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { Contract } from './contract.ts';
import { isRecord, parseRune, plain, type JsonValue, type RuneJson } from './json.ts';
import { readProblem, type ProblemDetails } from './problem.ts';
import { RuneReadError, readWriteAnswer, type ReadComponent } from './read.ts';
import { canShareWith, shareHandler, type ShareHost } from './share.ts';
import { createPageStore, type ComponentAddress, type PageStore } from './store.ts';
import type { ActionData, Change, Text } from './wire.ts';

export interface TransportRequest {
  readonly method: string;
  // Relative to the server's base address: the transport joins them.
  readonly url: string;
  readonly body: JsonValue | undefined;
  readonly headers: Readonly<Record<string, string>>;
}

export interface TransportResponse {
  readonly status: number;
  readonly json: RuneJson;
}

export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

// The time comes in from the caller: this package starts no timer of its own.
export interface Clock<Handle> {
  setInterval: (handler: () => void, ms: number) => Handle;
  clearInterval: (handle: Handle) => void;
}

export interface Device {
  readonly screen: string;
  readonly input: string;
  readonly abilities?: readonly string[];
}

export interface FetchResponse {
  readonly status: number;
  text: () => Promise<string>;
}

export type FetchFunction = (url: string, init: {
  method: string;
  headers: Record<string, string>;
  body?: string;
}) => Promise<FetchResponse>;

export type ActionContext = Readonly<Record<string, JsonValue>>;

export type NavigateHandler = (target: string, context: ActionContext) => void;
export type ActionHandler = (action: ActionData, context: ActionContext) => void | Promise<void>;
export type ConfirmHandler = (text: Text, action: ActionData) => boolean | Promise<boolean>;

export interface RunResult {
  // The server's status ("ok"), or "failed", "canceled" or "unhandled" when no answer was used.
  readonly status: string;
  readonly message?: Text;
  // A failed request: the problem details of the server (RFC 9457). Not there for a network failure.
  readonly problem?: ProblemDetails;
}

export interface ClientOptions<Handle> {
  readonly transport: Transport;
  readonly contract: Contract;
  readonly clock: Clock<Handle>;
  readonly device?: Device;
  // What the "share" action uses. Without one, a host registers its own onAction('share').
  readonly shareHost?: ShareHost;
  // The last answer the host kept of a page: the page starts on it while its fresh answer loads.
  readonly lastAnswer?: (link: string) => RuneJson | undefined;
}

export interface RuneClient {
  readonly store: PageStore;
  open: (link: string) => Promise<void>;
  shown: () => Promise<void>;
  close: () => void;
  run: (action: ActionData, context?: ActionContext) => Promise<RunResult>;
  // False for an action no handler runs (a "play" with no player): the view hides its button.
  canRun: (action: ActionData) => boolean;
  loadNext: (component: ReadComponent) => Promise<void>;
  // A change that did not come from run: from a socket, for example.
  applyChange: (change: Change) => Promise<void>;
  onNavigate: (handler: NavigateHandler) => void;
  onAction: (kind: string, handler: ActionHandler) => void;
  // Whether a handler is registered for the kind: a layer sets its default only when the host did not.
  hasAction: (kind: string) => boolean;
  onConfirm: (handler: ConfirmHandler) => void;
}

// Whether a client with these handlers can run the action. A view hides a button that it cannot run.
function canRunWith(handlers: ReadonlyMap<string, ActionHandler>, action: ActionData): boolean {
  if (action.kind === 'request' || action.kind === 'navigate')
    return true;

  if (action.kind === 'menu')
    return (action.items ?? []).some((item) => canRunWith(handlers, item.action));

  return handlers.has(action.kind);
}

// The form the server reads (ClientInfo.cs:85-86): "screen=tv; input=dpad; abilities=hdr,picture_in_picture".
export function deviceHeader(device: Device): string {
  const fields = [`screen=${device.screen}`, `input=${device.input}`];

  if (device.abilities !== undefined && device.abilities.length > 0) {
    fields.push(`abilities=${device.abilities.join(',')}`);
  }

  return fields.join('; ');
}

export function fetchTransport(fetchFunction: FetchFunction, baseUrl: string): Transport {
  return async (request) => {
    const { method, url, body } = request;
    const headers = body === undefined
      ? { ...request.headers }
      : { ...request.headers, 'content-type': 'application/json' };
    const response = await fetchFunction(`${baseUrl}${url}`, body === undefined
      ? { method, headers }
      : {
          method,
          headers,
          body: JSON.stringify(body),
        });
    const text = await response.text();

    return { status: response.status, json: bodyOfText(text) };
  };
}

// An answer that is no JSON (a proxy's HTML page) is kept as its text: the reader of a problem makes a problem of it.
function bodyOfText(text: string): RuneJson {
  if (text === '')
    return null;

  try {
    return parseRune(text);
  } catch {
    return text;
  }
}

type Outcome =
  | {
    readonly ok: true;
    readonly status: number;
    readonly json: RuneJson;
  } |
  { readonly ok: false; readonly message: string };

interface Failure {
  readonly message: string;
  readonly problem?: ProblemDetails;
}

interface Ticket {
  readonly epoch: number;
  readonly address: string;
  readonly seq: number;
}

const isSuccess = (status: number): boolean => status >= 200 && status < 300;

const NO_CONTENT = 204;
const NOT_FOUND = 404;

const hasNoContent = (outcome: Outcome): boolean => outcome.ok && outcome.status === NO_CONTENT;

// The body a request sends: the body of the action, with the values of a form laid over it by name.
function bodyOf(action: ActionData, values: JsonValue | undefined): JsonValue | undefined {
  const own = action.body === undefined
    ? undefined
    : plain(action.body);

  if (values === undefined || !isRecord(values))
    return own;

  if (own === undefined)
    return values;

  return isRecord(own)
    ? { ...own, ...values }
    : own;
}

// What a slot is asked with after a choice: what it was asked with before, with the new values over it by name.
function over(before: JsonValue | undefined, chosen: JsonValue | undefined): JsonValue | undefined {
  if (chosen === undefined)
    return before;

  return isRecord(before) && isRecord(chosen)
    ? { ...before, ...chosen }
    : chosen;
}

export function createRuneClient<Handle>(options: ClientOptions<Handle>) {
  const { transport, contract, clock, device } = options;
  const store = createPageStore(contract);
  const headers: Readonly<Record<string, string>> = device === undefined
    ? {}
    : { 'Rune-Device': deviceHeader(device) };

  // A new open or a close ends every load that is still on its way: its answer is dropped.
  let epoch = 0;
  const sequence = new Map<string, number>();
  const pendingNext = new Set<string>();
  const loadingSlots = new Set<string>();
  // The link of the page the store holds.
  let opened: string | undefined;
  // The changes heard while the page is being left; undefined while it is not.
  let heldChanges: Change[] | undefined;
  let intervals: Handle[] = [];
  let navigate: NavigateHandler | undefined;
  let confirm: ConfirmHandler | undefined;
  const handlers = new Map<string, ActionHandler>();

  if (options.shareHost !== undefined && canShareWith(options.shareHost)) {
    handlers.set('share', shareHandler(options.shareHost));
  }

  const begin = (address: string) => {
    const seq = (sequence.get(address) ?? 0) + 1;

    sequence.set(address, seq);

    return {
      epoch,
      address,
      seq,
    } as const satisfies Ticket;
  };

  // Only the newest load of an address, started in the current epoch, may land.
  const isCurrent = (ticket: Ticket): boolean =>
    ticket.epoch === epoch && sequence.get(ticket.address) === ticket.seq;

  async function send(method: string, url: string, body?: JsonValue): Promise<Outcome> {
    try {
      const response = await transport({
        method,
        url,
        body,
        headers,
      });

      return {
        ok: true,
        status: response.status,
        json: response.json,
      };
    } catch (error) {
      return { ok: false, message: error instanceof Error
        ? error.message
        : 'the request failed' };
    }
  }

  // Why a request did not give an answer to use: no answer at all, or a status of 300 or more, read as problem details.
  const failure = (outcome: Outcome): Failure | undefined => {
    if (!outcome.ok)
      return { message: outcome.message };

    if (isSuccess(outcome.status))
      return undefined;

    const problem = readProblem(outcome.json, outcome.status);

    return { message: problem.title, problem };
  };

  const slotOf = (link: string) =>
    store.getSnapshot().page?.slots.find((slot) => slot.link === link);

  // A slot that was asked with a body is asked again with the QUERY verb (Contract.cs:43-44).
  const ask = (address: string, body: JsonValue | undefined): Promise<Outcome> =>
    send(body === undefined
      ? 'GET'
      : 'QUERY', address, body);

  // Hands an answer to the store. One that failed or cannot be read marks its slot, and the content stays.
  function land(link: string, outcome: Outcome, retry: () => void, use: (json: RuneJson) => void) {
    const failed = failure(outcome);

    if (failed !== undefined || !outcome.ok) {
      store.markSlotFailed(link, failed?.message ?? 'the request failed', retry, failed?.problem);

      return;
    }

    try {
      use(outcome.json);
    } catch (error) {
      if (!(error instanceof RuneReadError))
        throw error;

      store.markSlotFailed(link, error.message, retry);
    }
  }

  async function loadSlot(link: string, asked?: JsonValue): Promise<void> {
    const ticket = begin(link);

    loadingSlots.add(link);

    const outcome = await ask(link, asked ?? slotOf(link)?.body);

    if (!isCurrent(ticket)) return;

    loadingSlots.delete(link);

    // 204: the slot has nothing to show now. The page keeps it, empty, for its next update.
    if (hasNoContent(outcome)) {
      store.emptySlot(link);

      return;
    }

    land(link, outcome, () => void loadSlot(link, asked), store.replaceSlot);
  }

  // Asks one component alone: the rest of its slot stays as it is.
  async function loadComponent(address: ComponentAddress): Promise<void> {
    const { link, target } = address;
    const slotSeq = sequence.get(link);
    const ticket = begin(target);
    const outcome = await ask(target, slotOf(link)?.body);

    // The slot was loaded again while this ran: that answer is the newer one.
    if (!isCurrent(ticket) || sequence.get(link) !== slotSeq) return;

    if (hasNoContent(outcome)) {
      store.replaceComponents(address);
    } else {
      land(link, outcome, () => void loadComponent(address), (json) =>
        store.replaceComponents(address, json));
    }

    if (slotOf(link)?.components.length === 0) {
      await loadSlot(link);
    }
  }

  const reloadAll = async (links: readonly string[]): Promise<void> => {
    await Promise.all(links.map((link) => loadSlot(link)));
  };

  const stopIntervals = (): void => {
    for (const handle of intervals) {
      clock.clearInterval(handle);
    }

    intervals = [];
  };

  function startIntervals(): void {
    for (const slot of store.getSnapshot().page?.slots ?? []) {
      for (const rule of slot.update ?? []) {
        if (rule.when !== 'interval' || rule.intervalMs === undefined || rule.intervalMs <= 0) continue;

        intervals.push(clock.setInterval(() => {
          void loadSlot(slot.link);
        }, rule.intervalMs));
      }
    }
  }

  function failPage(link: string, message: string, problem?: ProblemDetails): void {
    store.markPageFailed(message, () => void open(link), problem);
  }

  // Another page never shows the one before: it starts on its own last answer, or empty.
  function startOn(link: string): void {
    store.dropPage();
    opened = link;

    const last = options.lastAnswer?.(link);

    if (last === undefined) return;

    try {
      store.setPage(last);
    } catch (error) {
      // The fresh answer reports what the contract cannot read.
      if (!(error instanceof RuneReadError))
        throw error;
    }
  }

  async function open(link: string): Promise<void> {
    close();
    heldChanges = undefined;

    if (opened !== link) {
      startOn(link);
    }

    const ticket = begin(link);
    const outcome = await send('GET', link);

    if (!isCurrent(ticket)) return;

    const failed = failure(outcome);

    if (failed !== undefined || !outcome.ok) {
      // Gone, not out of reach: its last answer must not stand in for it.
      if (outcome.ok && outcome.status === NOT_FOUND) {
        store.dropPage();
      }

      failPage(link, failed?.message ?? 'the request failed', failed?.problem);

      return;
    }

    try {
      store.setPage(outcome.json);
    } catch (error) {
      if (!(error instanceof RuneReadError))
        throw error;

      failPage(link, error.message);

      return;
    }

    startIntervals();
  }

  async function shown(): Promise<void> {
    const slots = store.getSnapshot().page?.slots ?? [];

    const loading = slots.filter((slot) => slot.update?.some((rule) => rule.when === 'pageLoad'));

    await reloadAll(loading.map((slot) => slot.link));
  }

  function close(): void {
    epoch += 1;
    loadingSlots.clear();
    stopIntervals();
  }

  async function applyChange(change: Change): Promise<void> {
    if (heldChanges !== undefined) {
      heldChanges.push(change);

      return;
    }

    const { slotsToReload, componentsToReload } = store.applyChange(change);
    // The answer on its way to a loading slot can be from before the change: that slot is asked again whole.
    const isLoading = ({ link }: ComponentAddress): boolean => loadingSlots.has(link);
    const late = new Set(componentsToReload.filter(isLoading).map(({ link }) => link));
    const slots = slotsToReload.concat([...late]);
    const alone = componentsToReload.filter((address) => !isLoading(address));

    await Promise.all([reloadAll(slots), ...alone.map(loadComponent)]);
  }

  async function sendRequest(action: ActionData, values?: JsonValue): Promise<RunResult> {
    const body = bodyOf(action, values);
    const slot = action.method === 'QUERY'
      ? slotOf(action.target)
      : undefined;

    // A QUERY to a slot of this page is a read of that slot: a filter. Its answer is the slot, not a write answer.
    if (slot !== undefined) {
      await loadSlot(slot.link, over(slot.body, body));

      return { status: 'ok' };
    }

    const outcome = await send(action.method ?? 'GET', action.target, body);

    if (!outcome.ok)
      return { status: 'failed', message: outcome.message };

    // A failed write did not happen: it is the problem details of the server, and no change is applied.
    if (!isSuccess(outcome.status))
      return { status: 'failed', problem: readProblem(outcome.json, outcome.status) };

    try {
      const answer = readWriteAnswer(outcome.json, contract);

      for (const problem of answer.problems) {
        store.addProblem({ ...problem, path: `${action.target}:${problem.path}` });
      }

      const { status, message, change, words } = answer.value;

      store.words.take(words);

      const result = {
        status,
        ...(message === undefined
          ? {}
          : { message }),
      } as const satisfies RunResult;

      if (change !== undefined) {
        await applyChange(change);
      }

      return result;
    } catch (error) {
      if (!(error instanceof RuneReadError))
        throw error;

      return { status: 'failed', message: error.message };
    }
  }

  // The page can be about the very thing the write ends, so it hears no change until the next page opens.
  async function runAndLeave(
    action: ActionData,
    next: string,
    values: JsonValue | undefined,
    context: ActionContext,
  ): Promise<RunResult> {
    const waiting: Change[] = [];

    heldChanges = waiting;

    const result = await sendRequest(action, values);

    if (result.status === 'ok') {
      navigate?.(next, { ...context, replace: true });
    } else {
      heldChanges = undefined;
      await Promise.all(waiting.map(applyChange));
    }

    return result;
  }

  // Why the action does not run: nobody can ask its question, or the user said no.
  async function refusalOf(action: ActionData, question: Text): Promise<RunResult | undefined> {
    if (confirm === undefined) {
      store.addProblem({
        kind: 'noConfirmHandler',
        path: action.target,
        message: `the action '${action.kind}' asks for a confirm and no confirm handler is set`,
      });

      return { status: 'unhandled' };
    }

    return await confirm(question, action)
      ? undefined
      : { status: 'canceled' };
  }

  async function run(action: ActionData, given: ActionContext = {}): Promise<RunResult> {
    const { values, ...context } = given;
    // No question, no wait: the action starts in the same step as the press.
    const refusal = action.confirm === undefined
      ? undefined
      : await refusalOf(action, action.confirm);

    if (refusal !== undefined)
      return refusal;

    if (action.kind === 'request') {
      return action.thenOpen === undefined || navigate === undefined
        ? sendRequest(action, values)
        : runAndLeave(action, action.thenOpen, values, context);
    }

    if (action.kind === 'navigate' && navigate !== undefined) {
      navigate(action.target, context);

      return { status: 'ok' };
    }

    const handler = handlers.get(action.kind);

    if (handler === undefined) {
      store.addProblem({
        kind: 'unknownAction',
        path: action.target,
        message: `no handler for the action kind '${action.kind}'`,
      });

      return { status: 'unhandled' };
    }

    await handler(action, given);

    return { status: 'ok' };
  }

  async function loadNext(component: ReadComponent): Promise<void> {
    const { next, id } = component.props;

    if (typeof next !== 'string' || typeof id !== 'string' || pendingNext.has(id)) return;

    const link = store.slotLinkOf(id);

    if (link === undefined) return;

    // A slot that is loaded again while this runs makes this answer old: it would add the first part twice.
    const slotSeq = sequence.get(link);
    const ticket = begin(next);

    pendingNext.add(id);

    const outcome = await send('GET', next);

    pendingNext.delete(id);

    if (!isCurrent(ticket) || sequence.get(link) !== slotSeq) return;

    land(link, outcome, () => void loadNext(component), (json) =>
      store.appendNext(id, json));
  }

  return {
    store,
    open,
    shown,
    close,
    run,
    canRun: (action) => canRunWith(handlers, action),
    loadNext,
    applyChange,
    onNavigate(handler) {
      navigate = handler;
    },
    onAction(kind, handler) {
      handlers.set(kind, handler);
    },
    hasAction: (kind) => handlers.has(kind),
    onConfirm(handler) {
      confirm = handler;
    },
  } as const satisfies RuneClient;
}
