// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.runtime.Composable
import java.awt.Toolkit
import java.awt.datatransfer.StringSelection

// A desktop has no share sheet: the url goes to the clipboard.
@Composable
internal actual fun rememberPlatformShare(): RuneShare? = ClipboardShare

private val ClipboardShare = RuneShare { url ->
    runCatching { Toolkit.getDefaultToolkit().systemClipboard.setContents(StringSelection(url), null) }
}
