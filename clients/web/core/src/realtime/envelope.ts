// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { isList, isRecord, parseRune, plain, type JsonValue, type RuneJson } from '../json.ts';
import { readProblem, type ProblemDetails } from '../problem.ts';

// One message of the realtime connection, both ways. "topic" is the room it belongs to;
// "version" is the version of the data in that room, so an old message can be skipped.
export interface Envelope {
  readonly topic: string;
  readonly event: string;
  readonly payload?: JsonValue;
  readonly version?: number;
}

// The server's answer to a resync, for one room: the messages since the version asked, or "load again".
export interface RoomResync {
  readonly room: string;
  readonly reload: boolean;
  readonly envelopes: readonly Envelope[];
}

// The answer to a command: it was done, or refused with the reason.
export type RealtimeReply =
  | { readonly status: 'accepted'; readonly payload?: JsonValue } |
  { readonly status: 'refused'; readonly problem: ProblemDetails };

const read = (text: string): RuneJson | undefined => {
  try {
    return parseRune(text);
  } catch {
    return undefined;
  }
};

function envelopeOf(json: RuneJson | undefined): Envelope | undefined {
  if (!isRecord(json) || typeof json.topic !== 'string' || typeof json.event !== 'string')
    return undefined;

  return {
    topic: json.topic,
    event: json.event,
    ...(json.payload === undefined
      ? {}
      : { payload: plain(json.payload) }),
    ...(typeof json.version === 'number'
      ? { version: json.version }
      : {}),
  };
}

/** A message the server sent, or undefined when the text is not one. */
export function readEnvelope(text: string): Envelope | undefined {
  return envelopeOf(read(text));
}

/** The rooms of a resync answer; a room that is not readable is left out. */
export function readResync(text: string): RoomResync[] {
  const json = read(text);

  if (!isList(json))
    return [];

  return json.flatMap((item) => {
    if (!isRecord(item) || typeof item.room !== 'string')
      return [];

    const envelopes = isList(item.envelopes)
      ? item.envelopes.flatMap((envelope) => envelopeOf(envelope) ?? [])
      : [];

    return [{
      room: item.room,
      reload: item.reload === true,
      envelopes,
    }];
  });
}

/** The server's reply to a command. A reply that is not readable is a refusal. */
export function readReply(text: string) {
  const json = read(text);

  if (isRecord(json) && json.status === 'accepted') {
    return json.payload === undefined
      ? { status: 'accepted' } as const satisfies RealtimeReply
      : { status: 'accepted', payload: plain(json.payload) } as const satisfies RealtimeReply;
  }

  const problem = isRecord(json) && isRecord(json.problem)
    ? json.problem
    : {};
  const status = typeof problem.status === 'number'
    ? problem.status
    : 0;

  return { status: 'refused', problem: readProblem(problem, status) } as const satisfies RealtimeReply;
}
