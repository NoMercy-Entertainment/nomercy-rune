// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { watch, type WatchSource, type WatchStopHandle } from 'vue';

/** The server answers in the language of the request, so a changed language needs the page and the frame again. */
export function reopenOnLanguage(
  language: WatchSource<string>,
  reopen: () => void,
): WatchStopHandle {
  return watch(language, () =>
    reopen());
}
