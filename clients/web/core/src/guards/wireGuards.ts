import type { JsonValue } from '../json.ts';
import { appLogger } from '../log/appLogger.ts';

/** A value read from the server's JSON; undefined when the key is absent. */
export type Wire = JsonValue | undefined;

/** A JSON object from the server. */
export type WireRecord = Readonly<Record<string, JsonValue>>;

export function isWireRecord(value: Wire): value is WireRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isWireList(value: Wire): value is readonly JsonValue[] {
  return Array.isArray(value);
}

/** The text of a JSON value; undefined when the value is no text or an empty one. */
export function wireText(value: Wire): string | undefined {
  return typeof value === 'string' && value !== ''
    ? value
    : undefined;
}

/** The JSON value in a text; undefined when the text is no JSON. */
export function parseWire(text: string): Wire {
  try {
    const value: Wire = JSON.parse(text);

    return value;
  } catch (error: unknown) {
    appLogger('wire').debug('Text is not JSON:', error);

    return undefined;
  }
}

/** The text items of a JSON list; undefined when the value is no list. */
export function wireTexts(value: Wire): string[] | undefined {
  if (!isWireList(value))
    return undefined;

  return value.filter((item) => typeof item === 'string');
}
