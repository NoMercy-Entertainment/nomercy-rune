import type { FetchFunction, Logger } from '@nomercy-entertainment/rune';

import type { SendBlocks } from './problems.ts';

/** Where the server takes what an app could not draw. */
export const BLOCK_REPORTS = '/frame/problems';

/** Sends wrong blocks with `send`. A server that is away or too old to take them changes nothing for the viewer. */
export function sendBlocksWith(send: FetchFunction, log: Logger): SendBlocks {
  return (found) => {
    send(BLOCK_REPORTS, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(found),
    }).catch((error: Error) => {
      log.debug('block report not sent', { reason: error.message });
    });
  };
}
