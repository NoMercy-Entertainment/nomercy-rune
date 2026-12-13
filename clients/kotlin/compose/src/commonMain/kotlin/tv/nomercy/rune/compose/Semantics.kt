// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

@file:OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)

package tv.nomercy.rune.compose

import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import tv.nomercy.rune.Accessibility

// Facts that Compose semantics has no property for: a test and the adapter of an accessibility service read these.
public object RuneSemantics {
    public val Role: SemanticsPropertyKey<String> = SemanticsPropertyKey("RuneRole")
    public val Description: SemanticsPropertyKey<String> = SemanticsPropertyKey("RuneDescription")
    public val LabelledBy: SemanticsPropertyKey<String> = SemanticsPropertyKey("RuneLabelledBy")
    public val Level: SemanticsPropertyKey<Int> = SemanticsPropertyKey("RuneLevel")
    public val Expanded: SemanticsPropertyKey<Boolean> = SemanticsPropertyKey("RuneExpanded")
    public val Busy: SemanticsPropertyKey<Boolean> = SemanticsPropertyKey("RuneBusy")
    public val Current: SemanticsPropertyKey<Boolean> = SemanticsPropertyKey("RuneCurrent")
    public val Hidden: SemanticsPropertyKey<Boolean> = SemanticsPropertyKey("RuneHidden")
    public val HasPopup: SemanticsPropertyKey<String> = SemanticsPropertyKey("RuneHasPopup")
    public val KeyShortcut: SemanticsPropertyKey<String> = SemanticsPropertyKey("RuneKeyShortcut")
    public val Entry: SemanticsPropertyKey<Boolean> = SemanticsPropertyKey("RuneEntry")
    public val Order: SemanticsPropertyKey<Long> = SemanticsPropertyKey("RuneOrder")
    public val Field: SemanticsPropertyKey<RuneFieldInfo> = SemanticsPropertyKey("RuneField")
}

// The roles of the contract that Compose has a word for.
private val ROLES = mapOf(
    "button" to Role.Button,
    "checkbox" to Role.Checkbox,
    "switch" to Role.Switch,
    "radio" to Role.RadioButton,
    "tab" to Role.Tab,
    "image" to Role.Image,
    "img" to Role.Image,
    "listbox" to Role.DropdownList,
)

// "heading" in the component "/page/part#item" is "/page/part#heading".
internal fun partId(own: String?, part: String): String {
    val slot = own?.substringBefore('#')

    return if ("#" in part || slot == null || (slot == own && "#" !in own)) part else "$slot#$part"
}

public fun Modifier.runeSemantics(a11y: Accessibility?, translate: RuneTranslate, id: String? = null): Modifier =
    this.then(
        Modifier.semantics {
            if (id != null) testTag = id

            val rule = a11y ?: return@semantics

            rule.role?.let { name ->
                this[RuneSemantics.Role] = name
                ROLES[name]?.let { role = it }

                if (name == "heading") heading()
            }

            rule.label?.let { contentDescription = translate(it) }
            rule.description?.let { this[RuneSemantics.Description] = translate(it) }
            rule.level?.let { this[RuneSemantics.Level] = it.toInt() }
            rule.selected?.let { selected = it }
            rule.checked?.let { toggleableState = if (it) ToggleableState.On else ToggleableState.Off }
            rule.expanded?.let { this[RuneSemantics.Expanded] = it }
            rule.busy?.let { this[RuneSemantics.Busy] = it }
            rule.current?.let { this[RuneSemantics.Current] = it }
            rule.labelledBy?.let { this[RuneSemantics.LabelledBy] = partId(id, it) }

            if (rule.disabled == true) disabled()

            rule.hidden?.let {
                this[RuneSemantics.Hidden] = it

                if (it) hideFromAccessibility()
            }

            when (rule.live) {
                "polite" -> liveRegion = LiveRegionMode.Polite
                "assertive" -> liveRegion = LiveRegionMode.Assertive
            }
        },
    )
