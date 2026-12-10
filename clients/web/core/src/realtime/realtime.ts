// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { readEnvelope, readReply, readResync, type Envelope, type RealtimeReply } from './envelope.ts';

export type RealtimeState = 'online' | 'reconnecting' | 'offline';

export type RealtimeMethod = 'Join' | 'Leave' | 'Resync' | 'Send';

// What the engine needs of a connection: a SignalR hub, a socket, a test fake.
// The engine writes and reads the JSON text itself, so the connection's own JSON settings never shape the data.
export interface RealtimeLink {
  invoke: (method: RealtimeMethod, argument: string) => Promise<string>;
  onMessage: (handler: (text: string) => void) => void;
  onState: (handler: (state: RealtimeState) => void) => void;
}

export interface Realtime {
  state: () => RealtimeState;
  onState: (handler: (state: RealtimeState) => void) => () => void;
  // The rooms this app wants; the only list, sent again on every connect.
  rooms: () => readonly string[];
  join: (room: string) => Promise<void>;
  leave: (room: string) => Promise<void>;
  on: (room: string, handler: (envelope: Envelope) => void) => () => void;
  // The server no longer has what this room missed: what shows it loads again.
  onReload: (room: string, handler: () => void) => () => void;
  send: (envelope: Envelope) => Promise<RealtimeReply>;
}

type Listeners<T> = Map<string, Set<(value: T) => void>>;

function listen<T>(listeners: Listeners<T>, key: string, handler: (value: T) => void): () => void {
  const set = listeners.get(key) ?? new Set();

  set.add(handler);
  listeners.set(key, set);

  return () => set.delete(handler);
}

/** One connection, one room list and one resync after every (re)connect, so the rooms cannot drift. */
export function createRealtime(link: RealtimeLink) {
  let state: RealtimeState = 'offline';
  const rooms = new Set<string>();
  const versions = new Map<string, number>();
  const messages = new Map();
  const reloads = new Map();
  const states = new Set<(state: RealtimeState) => void>();

  function deliver(envelope: Envelope): void {
    const last = versions.get(envelope.topic);

    if (envelope.version !== undefined) {
      if (last !== undefined && envelope.version <= last) return;

      versions.set(envelope.topic, envelope.version);
    }

    for (const handler of messages.get(envelope.topic) ?? []) {
      handler(envelope);
    }
  }

  // SignalR gives a new connection on a reconnect and its rooms are gone: join them all, then fetch what was missed.
  async function rejoin(): Promise<void> {
    if (rooms.size === 0) return;

    await link.invoke('Join', JSON.stringify([...rooms]));

    const seen = Object.fromEntries([...rooms].flatMap((room) => {
      const version = versions.get(room);

      return version === undefined
        ? []
        : [[room, version]];
    }));

    if (Object.keys(seen).length === 0) return;

    const missed = await link.invoke('Resync', JSON.stringify(seen));

    for (const resync of readResync(missed)) {
      if (resync.reload) {
        versions.delete(resync.room);

        for (const handler of reloads.get(resync.room) ?? []) {
          handler(undefined);
        }
      }

      resync.envelopes.forEach(deliver);
    }
  }

  link.onMessage((text) => {
    const envelope = readEnvelope(text);

    if (envelope !== undefined) {
      deliver(envelope);
    }
  });

  link.onState((next) => {
    state = next;

    for (const handler of states) {
      handler(next);
    }

    if (next === 'online') {
      void rejoin();
    }
  });

  return {
    state: () => state,
    onState: (handler) => {
      states.add(handler);

      return () => states.delete(handler);
    },
    rooms: () => [...rooms],
    join: async (room) => {
      rooms.add(room);

      if (state === 'online') {
        await link.invoke('Join', JSON.stringify([room]));
      }
    },
    leave: async (room) => {
      rooms.delete(room);
      versions.delete(room);

      if (state === 'online') {
        await link.invoke('Leave', JSON.stringify([room]));
      }
    },
    on: (room, handler) => listen(messages, room, handler),
    onReload: (room, handler) => listen(reloads, room, handler),
    send: async (envelope) => {
      const reply = await link.invoke('Send', JSON.stringify(envelope));

      return readReply(reply);
    },
  } as const satisfies Realtime;
}
