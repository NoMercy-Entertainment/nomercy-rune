import type { ActionClient } from '@nomercy-entertainment/rune';

import { closeDrawer, openDrawer } from './drawerState.ts';

// The action kinds the server sends; the server holds the same two names.
export const OPEN_DRAWER_KIND = 'openDrawer';
export const CLOSE_DRAWER_KIND = 'closeDrawer';

/** Gives the client the two drawer actions; the action's target is the drawer's id. */
export function handleDrawerActions(client: ActionClient): void {
  client.onAction(OPEN_DRAWER_KIND, (action) =>
    openDrawer(action.target));

  client.onAction(CLOSE_DRAWER_KIND, (action) =>
    closeDrawer(action.target));
}
