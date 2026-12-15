// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { ActionHandler } from './client.ts';

// What a host can do for a "share" action. The core has no DOM: the Vue layer gives one from the browser.
export interface ShareHost {
  // The native share of the device. Missing when the host has none.
  readonly share?: (url: string) => Promise<void>;
  // The clipboard: the fallback when there is no native share.
  readonly copy?: (text: string) => Promise<void>;
  // Tells the user that something happened (a toast), when the host has one. The message is "copied".
  readonly notify?: (message: string) => void;
}

export const canShareWith = (host: ShareHost): boolean =>
  host.share !== undefined || host.copy !== undefined;

// The error the browser gives when the user closes the share sheet.
const isClosedByUser = (error: Error): boolean => error.name === 'AbortError';

// Native share first; the clipboard when there is none or it fails. A share the user closes is done.
export function shareHandler(host: ShareHost): ActionHandler {
  return async (action) => {
    if (host.share !== undefined) {
      try {
        await host.share(action.target);

        return;
      } catch (error) {
        if (error instanceof Error && isClosedByUser(error)) return;
      }
    }

    if (host.copy === undefined) return;

    await host.copy(action.target);
    host.notify?.('copied');
  };
}
