// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.runtime.Composable

// No iOS share sheet yet: the layer leaves "share" to the host, and a button with that action hides.
@Composable
internal actual fun rememberPlatformShare(): RuneShare? = null
