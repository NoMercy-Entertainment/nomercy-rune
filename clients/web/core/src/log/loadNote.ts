import type { Logger } from './logger.ts';

/** Told why a kept answer was not replaced. The store goes on with the last answer; nothing is shown. */
export type LoadNote = (reason: string) => void;

export const noNote: LoadNote = () => undefined;

/** The reason of a load that got no answer at all. */
export const NO_ANSWER = 'no answer';

/** An empty exception message still has a useful name in the log. */
export const loadReason = (error?: Error): string =>
  error === undefined
    ? NO_ANSWER
    : error.message || error.name;

/** A note that goes to the log as a warning, so a store that keeps its last answer is not silent. */
export function loadNoteTo(log: Logger, what: string): LoadNote {
  return (reason) => log.warn(`${what} not loaded`, { reason });
}
