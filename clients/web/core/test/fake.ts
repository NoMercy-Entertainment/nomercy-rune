// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import type { Clock, RuneJson, Transport, TransportRequest } from '../src/index.ts';
import { REPO, readAnswerFile } from './support.ts';

// What the server would answer: the saved files, found by the method and address in the lock file.
const API = '/api/v1';

interface LockRow {
  readonly status: number;
  readonly method: string;
  readonly url: string;
  // The Rune-Device header the saved answer was asked with. Empty: none.
  readonly client: string;
}

const lock = new Map<string, LockRow>(readFileSync(`${REPO}reference/reference.lock.tsv`, 'utf8')
  .split(/\r?\n/)
  .slice(1)
  .filter((line) => line.length > 0)
  .map((line) => {
    const [file = '', status = '', method = '', path = '', client = ''] = line.split('\t');

    return [file, {
      status: Number(status),
      method,
      url: path.slice(API.length),
      client,
    }];
  }));

interface Route {
  readonly method: string;
  readonly url: string;
  readonly status: number;
  readonly json: RuneJson;
  readonly gate?: Promise<void>;
  readonly rejects?: string;
}

export interface FakeServer {
  readonly transport: Transport;
  readonly requests: TransportRequest[];
  // Answers with a saved file, at the method and address the lock file gives it. Several files at one
  // address are answered in turn; the last one stays.
  serve: (...files: string[]) => void;
  // An answer that is not a saved file.
  serveJson: (method: string, url: string, status: number, json: RuneJson) => void;
  // The next answer of this address waits until the returned function is called.
  hold: (file: string) => () => void;
  rejectAll: (method: string, url: string, message: string) => void;
  urls: () => string[];
}

export const lockRow = (file: string): LockRow => {
  const row = lock.get(file);

  if (row === undefined)
    throw new Error(`${file} is not in the lock file`);

  return row;
};

export function createFakeServer() {
  const routes: Route[] = [];
  const served = new Map<string, number>();
  const requests: TransportRequest[] = [];

  const add = (route: Route): void => {
    routes.push(route);
  };

  const transport: Transport = async (request) => {
    requests.push(request);

    const key = `${request.method} ${request.url}`;
    const matching = routes.filter((route) => `${route.method} ${route.url}` === key);
    const turn = served.get(key) ?? 0;
    const route = matching[Math.min(turn, matching.length - 1)];

    served.set(key, turn + 1);

    if (route === undefined)
      return { status: 404, json: { status: 'error' } };

    if (route.gate !== undefined) {
      await route.gate;
    }

    if (route.rejects !== undefined)
      throw new Error(route.rejects);

    return { status: route.status, json: route.json };
  };

  return {
    transport,
    requests,
    serve(...files) {
      for (const file of files) {
        const { status, method, url } = lockRow(file);

        add({
          method,
          url,
          status,
          json: readAnswerFile(file),
        });
      }
    },
    serveJson(method, url, status, json) {
      add({
        method,
        url,
        status,
        json,
      });
    },
    hold(file) {
      const { status, method, url } = lockRow(file);
      let release = (): void => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });

      add({
        method,
        url,
        status,
        json: readAnswerFile(file),
        gate,
      });

      return release;
    },
    rejectAll(method, url, message) {
      add({
        method,
        url,
        status: 0,
        json: null,
        rejects: message,
      });
    },
    urls: () => requests.map((request) => request.url),
  } as const satisfies FakeServer;
}

export interface FakeClock extends Clock<number> {
  // Moves time on by hand and runs every timer that falls due.
  advance: (ms: number) => void;
  active: () => number;
}

export function createFakeClock() {
  const timers = new Map<number, {
    handler: () => void;
    ms: number;
    due: number;
  }>();
  let now = 0;
  let nextHandle = 1;

  return {
    setInterval(handler, ms) {
      const handle = nextHandle;

      nextHandle += 1;

      timers.set(handle, {
        handler,
        ms,
        due: now + ms,
      });

      return handle;
    },
    clearInterval(handle) {
      timers.delete(handle);
    },
    advance(ms) {
      const end = now + ms;

      for (;;) {
        const due = [...timers.values()].filter((timer) => timer.due <= end);
        const first = due.sort((left, right) => left.due - right.due)[0];

        if (first === undefined) break;

        now = first.due;
        first.due += first.ms;
        first.handler();
      }

      now = end;
    },
    active: () => timers.size,
  } as const satisfies FakeClock;
}
