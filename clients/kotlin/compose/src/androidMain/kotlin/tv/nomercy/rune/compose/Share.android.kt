// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import android.app.Activity
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext

// The share sheet of Android: a text intent with the url.
@Composable
internal actual fun rememberPlatformShare(): RuneShare? {
    val context = LocalContext.current

    return remember(context) {
        RuneShare { url ->
            val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url)
            val sheet = Intent.createChooser(send, null)

            // Outside an activity there is no task to start the sheet in.
            if (context !is Activity) sheet.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

            context.startActivity(sheet)
        }
    }
}
