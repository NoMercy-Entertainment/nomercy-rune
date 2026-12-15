// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { ShareHost } from '@nomercy-entertainment/rune';

// The parts of `navigator` that a share uses. A test passes a small one.
export interface NavigatorLike {
  readonly share?: (data: { url: string }) => Promise<void>;
  readonly clipboard?: { readonly writeText: (text: string) => Promise<void> };
}

// The share of a browser: the native share when it has one, the clipboard when it has not.
// Without a navigator (node, SSR) it shares nothing, so the plugin still installs.
export function browserShareHost(nav: NavigatorLike = globalThis.navigator ?? {}): ShareHost {
  const { share, clipboard } = nav;
  const shareUrl = async (url: string): Promise<void> => nav.share?.({ url });
  const copyText = async (text: string): Promise<void> => clipboard?.writeText(text);

  return {
    share: share === undefined
      ? undefined
      : shareUrl,
    copy: clipboard === undefined
      ? undefined
      : copyText,
  } as const satisfies ShareHost;
}
