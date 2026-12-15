// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.runtime.Composable

// What a "share" action does with its url. The default is the share of the platform; a host passes its own.
public fun interface RuneShare {
    public fun share(url: String)
}

// The share of the platform, or null where there is none: the layer then leaves "share" to the host and the button hides.
@Composable
internal expect fun rememberPlatformShare(): RuneShare?
