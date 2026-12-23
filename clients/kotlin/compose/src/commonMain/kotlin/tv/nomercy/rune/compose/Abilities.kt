// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.foundation.clickable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import tv.nomercy.rune.Accessibility
import tv.nomercy.rune.ActionData
import tv.nomercy.rune.FieldRule
import tv.nomercy.rune.FocusRule
import tv.nomercy.rune.RunResult
import tv.nomercy.rune.UiAction
import tv.nomercy.rune.asString
import tv.nomercy.rune.fieldErrors

// One button of the `actions` of a component, or one item of its `menu`. A kit draws it and puts `modifier` on it.
public class RuneActionBinding internal constructor(
    public val id: String,
    public val title: String?,
    public val icon: String?,
    // The address of a picture to draw in place of the icon.
    public val image: String?,
    // What a press runs: a view reads its kind (a menu opens), an app its sources.
    public val action: ActionData,
    public val isPrimary: Boolean,
    public val isDestructive: Boolean,
    public val isDisabled: Boolean,
    // A toggle: whether it is on now. A plain button has null.
    public val isOn: Boolean?,
    public val keyShortcut: String?,
    public val modifier: Modifier,
    public val run: () -> Unit,
)

// The `menu` of a component: the items, the opener, and the list that holds them.
public class RuneMenu internal constructor(
    public val items: List<RuneActionBinding>,
    public val open: Boolean,
    public val show: () -> Unit,
    public val close: () -> Unit,
    public val toggle: () -> Unit,
    public val trigger: Modifier,
    public val list: Modifier,
)

public class RuneAbilityState internal constructor(
    public val disabled: Boolean,
    // A form (a component with `on.submit`) is sending.
    public val busy: Boolean,
    // The element at the end of a list takes this: `nearEnd` runs when it comes into view.
    public val sentinel: Modifier,
)

// Everything the contract says about one component, from one call. A kit view puts `modifier` on its root.
public class RuneAbilities internal constructor(
    public val modifier: Modifier,
    public val field: RuneField,
    public val state: RuneAbilityState,
    public val actions: List<RuneActionBinding>,
    public val menu: RuneMenu,
)

private fun actionsOf(value: JsonElement?): List<UiAction> =
    (value as? JsonArray)?.mapNotNull { UiAction.fromJson(it) }.orEmpty()

// The toggles the user flipped, by id. A new list from the server drops them: its `isOn` wins.
private typealias Flips = MutableMap<String, Boolean>

@Composable
private fun rememberFlips(source: List<UiAction>): Flips = remember(source) { mutableStateMapOf() }

private fun Flips.isOn(item: UiAction): Boolean? = item.isOn?.let { this[item.id] ?: it }

private fun RuneContext.runAction(item: UiAction, trigger: String, flips: Flips) {
    val isOn = flips.isOn(item)
    val undo = item.undo.takeIf { isOn == true }

    scope.launch {
        val result = client.run(undo ?: item.action, mapOf("trigger" to JsonPrimitive(trigger), "action" to JsonPrimitive(item.id)))

        // A toggle that is on and has no `undo` runs its action again and stays on.
        if (result.status == "ok" && (isOn == false || undo != null)) flips[item.id] = isOn != true
    }
}

private fun binding(rune: RuneContext, item: UiAction, flips: Flips, ran: () -> Unit, extra: Modifier): RuneActionBinding {
    val disabled = item.isDisabled == true
    val isOn = flips.isOn(item)
    val press = {
        if (!disabled) {
            ran()
            rune.runAction(item, "press", flips)
        }
    }

    return RuneActionBinding(
        id = item.id,
        title = item.title?.let(rune.translate),
        icon = item.icon,
        image = item.image,
        action = item.action,
        isPrimary = item.isPrimary == true,
        isDestructive = item.isDestructive == true,
        isDisabled = disabled,
        isOn = isOn,
        keyShortcut = item.key,
        modifier = Modifier
            .semantics {
                item.key?.let { this[RuneSemantics.KeyShortcut] = it }
                isOn?.let { toggleableState = ToggleableState(it) }
            }
            .then(extra)
            .clickable(enabled = !disabled, role = Role.Button, onClick = press),
        run = press,
    )
}

// One listener for the root of the component: the key of an action runs it.
private fun shortcuts(rune: RuneContext, source: List<UiAction>, flips: Flips, ran: () -> Unit): Modifier = Modifier.onKeyEvent { event ->
    if (event.type != KeyEventType.KeyDown) return@onKeyEvent false

    val hit = source.firstOrNull { item -> item.key?.let { keyOfName(it) } == event.key }

    if (hit == null || hit.isDisabled == true) return@onKeyEvent false

    ran()
    rune.runAction(hit, "key", flips)

    true
}

// The `actions` of a component, as data for its buttons.
@Composable
public fun rememberActions(source: List<UiAction>): List<RuneActionBinding> = rememberActions(source, rememberFlips(source))

@Composable
private fun rememberActions(source: List<UiAction>, flips: Flips): List<RuneActionBinding> {
    val rune = rune()

    return source.map { binding(rune, it, flips, {}, Modifier) }
}

// The `menu` of a component: the items, the opener, and the list that holds them.
@Composable
public fun rememberMenu(source: List<UiAction>): RuneMenu = rememberMenu(source, rememberFlips(source))

// `shown` holds the menu open from outside (the "menu" action); `onClose` tells the owner it closed.
@Composable
private fun rememberMenu(source: List<UiAction>, flips: Flips, shown: Boolean = false, onClose: () -> Unit = {}): RuneMenu {
    val rune = rune()
    var own by remember { mutableStateOf(false) }
    val open = own || shown
    val opener = remember { FocusRequester() }
    val requesters = remember(source.size) { List(source.size) { FocusRequester() } }
    val active = remember { intArrayOf(-1) }
    val close = {
        own = false
        onClose()
    }

    FocusFirstWhenShown(shown, source, requesters)

    val items = source.mapIndexed { index, item ->
        binding(
            rune,
            item,
            flips,
            close,
            Modifier
                .semantics { this[RuneSemantics.Role] = "menuitem" }
                .focusRequester(requesters[index])
                .onFocusChanged { if (it.isFocused) active[0] = index },
        )
    }

    val trigger = Modifier
        .focusRequester(opener)
        .semantics {
            this[RuneSemantics.HasPopup] = "menu"
            this[RuneSemantics.Expanded] = open
        }
        .clickable(role = Role.Button) { if (open) close() else own = true }

    val list = menuList(source, requesters, active, opener, close)

    return RuneMenu(items, open, { own = true }, close, { if (open) close() else own = true }, trigger, list)
}

// A menu held open by an action puts focus on its first enabled item, once the kit has drawn the list.
@Composable
private fun FocusFirstWhenShown(shown: Boolean, source: List<UiAction>, requesters: List<FocusRequester>) {
    LaunchedEffect(shown, requesters) {
        if (shown) {
            androidx.compose.runtime.withFrameNanos { }
            androidx.compose.runtime.withFrameNanos { }
            source.indices.firstOrNull { source[it].isDisabled != true }?.let { runCatching { requesters[it].requestFocus() } }
        }
    }
}

// The list of a menu: the arrow keys move between the enabled items, and Escape closes it and puts focus back.
private fun menuList(source: List<UiAction>, requesters: List<FocusRequester>, active: IntArray, opener: FocusRequester, close: () -> Unit): Modifier = Modifier
    .semantics { this[RuneSemantics.Role] = "menu" }
    .onPreviewKeyEvent { event ->
        if (event.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false

        if (event.key == Key.Escape) {
            close()
            runCatching { opener.requestFocus() }

            return@onPreviewKeyEvent true
        }

        val enabled = source.indices.filter { source[it].isDisabled != true }
        val next = nextIndex(event.key, enabled.indexOf(active[0]), enabled.size) ?: return@onPreviewKeyEvent false

        runCatching { requesters[enabled[next]].requestFocus() }

        true
    }

// The menu of the "menu" action: it is there while an action of that kind is open, and null otherwise.
// Call it once, in the view that draws the popup.
@Composable
public fun rememberActionMenu(): RuneMenu? {
    val rune = rune()
    val items = rune.menuItems.orEmpty()
    val menu = rememberMenu(items, rememberFlips(items), rune.menuItems != null) { rune.menuItems = null }

    return if (rune.menuItems == null) null else menu
}

// A field of one line takes Enter as "send the form". Choices, toggles and the like do not.
private fun Modifier.runeFormEnter(form: FormScope, interactor: Interactor): Modifier = onPreviewKeyEvent { event ->
    if (event.type != KeyEventType.KeyDown || (event.key != Key.Enter && event.key != Key.NumPadEnter)) {
        return@onPreviewKeyEvent false
    }

    val entry = form.entries.firstOrNull { it.focused() && it.rule() != null }

    if (entry == null || !entry.singleLine || !interactor.has("submit")) return@onPreviewKeyEvent false

    interactor.fire("submit")

    true
}

private val TYPING = setOf(
    RuneInputKind.Text, RuneInputKind.Number, RuneInputKind.Date, RuneInputKind.Time, RuneInputKind.DateTime, RuneInputKind.Email,
    RuneInputKind.Url, RuneInputKind.Password, RuneInputKind.Search, RuneInputKind.Phone, RuneInputKind.LongText,
)

// What the contract says in the props of one component: read once, and kept while the props stay the same.
private class ReadAbilities(props: JsonObject) {
    val id: String? = props["id"].asString()
    val a11y: Accessibility? = Accessibility.fromJson(props["a11y"])
    val rule: FieldRule? = FieldRule.fromJson(props["field"])
    val focus: FocusRule? = FocusRule.fromJson(props["focus"])
    val on: Map<String, ActionData> = onMapOf(props["on"])
    val actions: List<UiAction> = actionsOf(props["actions"])
    val menu: List<UiAction> = actionsOf(props["menu"])
}

// The four abilities of a component (interactions, accessibility, fields, focus) and its actions and menu, from its props.
@Composable
public fun rememberAbilities(props: JsonObject, options: RuneInteractionOptions = RuneInteractionOptions()): RuneAbilities {
    val rune = rune()
    val node = LocalRuneNode.current
    val form = LocalFormScope.current
    val ownForm = node?.form
    val ownFocus = node?.focus
    val parentFocus = node?.parentFocus
    val read = remember(props) { ReadAbilities(props) }
    val id = read.id
    val a11y = read.a11y
    val rule = read.rule
    val focusRule = read.focus
    val on = read.on
    val disabled = a11y?.disabled == true || options.disabled
    val requester = remember { FocusRequester() }
    val translate = rune.translate
    val actionSource = read.actions
    val menuSource = read.menu

    val interactor = remember { Interactor(on, options, options.timers ?: rune.timers, disabled, { _, _ -> }, rune.drops) }

    interactor.on = on
    interactor.options = options
    interactor.timers = options.timers ?: rune.timers
    interactor.disabled = disabled

    val change = remember { arrayOf({}) }
    val (field, state) = rememberFieldState(rule, translate, form, requester, disabled) { change[0]() }

    change[0] = { interactor.fire("change") }

    interactor.run = { action, trigger ->
        rune.scope.launch {
            val context = mapOf<String, JsonElement>("trigger" to JsonPrimitive(trigger))
            val result: RunResult? = if (ownForm != null && trigger == "submit") {
                submitForm(ownForm) { values -> rune.client.run(action, context + ("values" to JsonObject(values))) }
            } else {
                rune.client.run(action, context)
            }

            if (result != null) {
                // The field errors of the problem details of a failed write (RFC 9457), by the name of the field.
                val errors = result.problem?.let(::fieldErrors)

                if (ownForm != null && trigger == "submit") ownForm.answered = errors

                val name = rule?.name

                if (name != null && errors != null) state.own = errors[name]?.let(translate)
            }
        }
    }

    DisposableEffect(interactor) {
        rune.drops.add(interactor)
        onDispose {
            rune.drops.remove(interactor)
            interactor.clear()
        }
    }

    val actionFlips = rememberFlips(actionSource)
    val menuFlips = rememberFlips(menuSource)
    val actions = rememberActions(actionSource, actionFlips)
    val menu = rememberMenu(menuSource, menuFlips)

    // Focus: a member of the group or trap above it, and the start and the end of its own trap.
    val typing = rule != null && fieldKindOf(rule.type).input in TYPING
    val member = if (focusRule?.focusable == true && parentFocus != null) {
        remember(parentFocus) { FocusMember(requester, parentFocus.places++) }
    } else {
        null
    }

    if (member != null && parentFocus != null) {
        member.order = focusRule?.order ?: 0
        member.entry = focusRule?.entry == true

        DisposableEffect(parentFocus, member) {
            parentFocus.members.add(member)
            onDispose { parentFocus.members.remove(member) }
        }
    }

    val restore = remember { focusRule?.restore == true }
    val before = remember { rune.tracker.last }

    if (ownFocus != null || restore) {
        LaunchedEffect(Unit) {
            if (ownFocus?.trap == true) {
                androidx.compose.runtime.withFrameNanos { }
                ownFocus.start()?.let { runCatching { it.requester.requestFocus() } }
            }
        }

        DisposableEffect(Unit) {
            onDispose {
                if (restore && before != null) {
                    rune.scope.launch {
                        androidx.compose.runtime.withFrameNanos { }
                        runCatching { before.requestFocus() }
                    }
                }
            }
        }
    }

    val typingHeld = remember { booleanArrayOf(false) }

    DisposableEffect(parentFocus) {
        onDispose {
            if (typingHeld[0]) {
                typingHeld[0] = false
                parentFocus?.typingChanged(-1)
            }
        }
    }

    val onFocused: (Boolean) -> Unit = { focused ->
        state.focused = focused

        if (typing && focused != typingHeld[0]) {
            typingHeld[0] = focused
            parentFocus?.typingChanged(if (focused) 1 else -1)
        }

        if (focused) interactor.fire("focus") else interactor.fire("blur")
        if (!focused) state.commit()
    }

    val focusable = rule == null && focusRule?.focusable != false &&
        (focusRule?.focusable == true || on.keys.any { it == "press" || it == "longPress" || it.startsWith("key:") })

    val modifier = Modifier
        .runeSemantics(a11y, translate, id)
        .semantics {
            field.info()?.let { this[RuneSemantics.Field] = it }

            if (focusRule?.entry == true) this[RuneSemantics.Entry] = true

            focusRule?.order?.let { this[RuneSemantics.Order] = it }
        }
        .then(if (ownForm != null) Modifier.runeFormEnter(ownForm, interactor) else Modifier)
        .then(if (ownFocus?.group == true) Modifier.runeGroupKeys(ownFocus) else Modifier)
        .then(if (ownFocus?.trap == true) Modifier.runeTrapKeys(ownFocus) else Modifier)
        .then(if (actionSource.isNotEmpty()) shortcuts(rune, actionSource, actionFlips) {} else Modifier)
        .then(if (menuSource.isNotEmpty()) shortcuts(rune, menuSource, menuFlips) { menu.close() } else Modifier)
        .runeInteractions(interactor, native = rule != null)
        .runeFocus(requester, parentFocus, member, rune.tracker, focusable, onFocused)

    return RuneAbilities(
        modifier = modifier,
        field = field,
        state = RuneAbilityState(disabled, ownForm?.busy == true, Modifier.runeSentinel(interactor)),
        actions = actions,
        menu = menu,
    )
}
