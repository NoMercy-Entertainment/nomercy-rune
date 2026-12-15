// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTag
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.Text
import tv.nomercy.rune.asString

// Plain test views: no looks. A kit draws these jobs with its own components; the layer gives them the same calls.

private fun JsonObject.text(name: String): String = this[name].asString() ?: ""

val TestTile: RuneView = { props ->
    val abilities = rememberAbilities(props)
    val actionMenu = rememberActionMenu()

    Box(Modifier.fillMaxWidth().then(abilities.modifier)) {
        Column {
            BasicText(props.text("title"))

            if (actionMenu != null && actionMenu.open) {
                Column(Modifier.semantics { testTag = "actionmenu" }.then(actionMenu.list)) {
                    for (item in actionMenu.items) {
                        BasicText(item.title ?: item.id, Modifier.semantics { testTag = "actionmenu:${item.id}" }.then(item.modifier))
                    }
                }
            }

            for (action in abilities.actions) {
                BasicText(action.title ?: action.id, Modifier.semantics { testTag = "action:${action.id}" }.then(action.modifier))
            }

            if (abilities.menu.items.isNotEmpty()) {
                BasicText("Menu", Modifier.semantics { testTag = "menu" }.then(abilities.menu.trigger))

                if (abilities.menu.open) {
                    Column(Modifier.semantics { testTag = "menu-list" }.then(abilities.menu.list)) {
                        for (item in abilities.menu.items) {
                            BasicText(item.title ?: item.id, Modifier.semantics { testTag = "item:${item.id}" }.then(item.modifier))
                        }
                    }
                }
            }
        }
    }
}

val TestGroup: RuneView = { props ->
    val abilities = rememberAbilities(props)

    if (hasNearEnd(props)) {
        Column(Modifier.then(abilities.modifier)) {
            Column(Modifier.size(width = 200.dp, height = 100.dp).semantics { testTag = "scroller" }.verticalScroll(rememberScrollState())) {
                Children("items")
                Spacer(Modifier.height(3000.dp))
                Box(Modifier.size(10.dp).semantics { testTag = "sentinel" }.then(abilities.state.sentinel))
            }
        }
    } else {
        Column(Modifier.then(abilities.modifier).semantics { }) {
            BasicText(if (abilities.state.busy) "busy" else "idle", Modifier.semantics { testTag = "busy:${props.text("id")}" })
            Children("items")
        }
    }
}

private fun hasNearEnd(props: JsonObject): Boolean = (props["on"] as? JsonObject)?.get("nearEnd") != null

val TestInput: RuneView = { props ->
    val abilities = rememberAbilities(props)
    val field = abilities.field
    val name = field.name ?: "?"

    Column {
        BasicText(props.text("title"))

        when (field.kind.input) {
            RuneInputKind.Toggle ->
                Box(Modifier.then(abilities.modifier).clickable { field.toggle() }) { BasicText(if (field.value.toString() == "true") "on" else "off") }

            RuneInputKind.Choice ->
                Column(Modifier.then(abilities.modifier)) {
                    for (option in field.options) {
                        BasicText(
                            option.label,
                            Modifier.semantics { testTag = "option:$name:${option.value}" }.clickable(enabled = !option.disabled) { field.select(option.value) },
                        )
                    }
                }

            else ->
                BasicTextField(
                    value = field.text,
                    onValueChange = field::writeText,
                    modifier = Modifier.then(abilities.modifier),
                    singleLine = field.kind.singleLine,
                    readOnly = field.readOnly,
                    keyboardOptions = KeyboardOptions(keyboardType = field.kind.keyboard, imeAction = field.kind.imeAction),
                    visualTransformation = if (field.kind.secret) PasswordVisualTransformation() else VisualTransformation.None,
                )
        }

        BasicText("errors=" + field.errors.joinToString(",") { it.rule }, Modifier.semantics { testTag = "errors:$name" })
        BasicText("message=" + field.errors.joinToString("") { it.message ?: "" }, Modifier.semantics { testTag = "message:$name" })
        BasicText("value=" + field.value.toString(), Modifier.semantics { testTag = "value:$name" })
    }
}

// Used by tests that name a Text.
fun plain(value: String): Text = Text.Plain(value)
