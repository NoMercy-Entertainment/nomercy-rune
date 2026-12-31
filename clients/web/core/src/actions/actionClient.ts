import type { ActionData } from '../wire.ts';

/** The part of the Rune client that takes a handler for an action kind. */
export interface ActionClient {
  onAction: (kind: string, handler: (action: ActionData) => void) => void;
}
