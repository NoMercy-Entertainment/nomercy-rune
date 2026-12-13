// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import kotlin.math.abs
import kotlin.math.roundToLong
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import tv.nomercy.rune.FieldRule
import tv.nomercy.rune.Text

public enum class RuneInputKind { Text, Number, Date, Time, DateTime, Color, Email, Url, Password, Search, Phone, Toggle, Choice, File, Range, LongText }

// What a kit draws for a field type, as data: the kit picks the composable.
public data class RuneFieldKind(
    val input: RuneInputKind,
    val keyboard: KeyboardType,
    val imeAction: ImeAction,
    val singleLine: Boolean,
    val secret: Boolean,
) {
    val keyboardOptions: KeyboardOptions get() = KeyboardOptions(keyboardType = keyboard, imeAction = imeAction)
}

private fun kindOf(input: RuneInputKind, keyboard: KeyboardType = KeyboardType.Text, ime: ImeAction = ImeAction.Done) =
    RuneFieldKind(input, keyboard, ime, singleLine = input != RuneInputKind.LongText, secret = input == RuneInputKind.Password)

private val KINDS = mapOf(
    "text" to kindOf(RuneInputKind.Text),
    "number" to kindOf(RuneInputKind.Number, KeyboardType.Decimal),
    "date" to kindOf(RuneInputKind.Date, KeyboardType.Number),
    "time" to kindOf(RuneInputKind.Time, KeyboardType.Number),
    "dateTime" to kindOf(RuneInputKind.DateTime, KeyboardType.Number),
    "color" to kindOf(RuneInputKind.Color),
    "email" to kindOf(RuneInputKind.Email, KeyboardType.Email),
    "url" to kindOf(RuneInputKind.Url, KeyboardType.Uri),
    "password" to kindOf(RuneInputKind.Password, KeyboardType.Password),
    "search" to kindOf(RuneInputKind.Search, ime = ImeAction.Search),
    "phone" to kindOf(RuneInputKind.Phone, KeyboardType.Phone),
    "toggle" to kindOf(RuneInputKind.Toggle),
    "choice" to kindOf(RuneInputKind.Choice),
    "file" to kindOf(RuneInputKind.File),
    "range" to kindOf(RuneInputKind.Range, KeyboardType.Number),
    "longText" to kindOf(RuneInputKind.LongText, ime = ImeAction.Default),
)

// A type that the layer does not know is one line of text.
public fun fieldKindOf(type: String?): RuneFieldKind = KINDS[type ?: "text"] ?: KINDS.getValue("text")

public enum class RuneFieldRule(public val id: String) {
    Required("required"), Min("min"), Max("max"), MinDate("minDate"), MaxDate("maxDate"),
    Step("step"), MinLength("minLength"), MaxLength("maxLength"), Pattern("pattern"),
}

public data class RuneFieldError(val rule: String, val message: String?)

public data class RuneChoice(val value: String, val label: String, val disabled: Boolean)

// All a field says about itself, on the semantics of its node.
public data class RuneFieldInfo(
    val name: String,
    val kind: RuneInputKind,
    val required: Boolean,
    val readOnly: Boolean,
    val multiple: Boolean,
    val placeholder: String?,
    val accept: String?,
    val min: Double?,
    val max: Double?,
    val minDate: String?,
    val maxDate: String?,
    val minLength: Long?,
    val maxLength: Long?,
    val pattern: String?,
    val step: Double?,
    val invalid: Boolean,
    val options: List<RuneChoice>,
)

private fun isEmpty(value: JsonElement): Boolean =
    value is JsonNull || (value is JsonPrimitive && (value.content == "" && value.isString || (!value.isString && value.content == "false"))) ||
        (value is JsonArray && value.isEmpty())

private fun numberOf(value: JsonElement): Double? = (value as? JsonPrimitive)?.takeIf { it !is JsonNull && it.content.isNotBlank() }?.content?.toDoubleOrNull()

private fun fits(pattern: String, text: String): Boolean = try {
    Regex("^(?:$pattern)$").matches(text)
} catch (_: IllegalArgumentException) {
    true
}

// A date, a time and a dateTime are written so that text order is time order: compare the part both have.
private fun before(one: String, other: String): Boolean {
    val length = minOf(one.length, other.length)

    return one.substring(0, length) < other.substring(0, length)
}

private fun onStep(value: Double, base: Double, step: Double): Boolean {
    val steps = (value - base) / step

    return abs(steps - steps.roundToLong()) < 1e-7
}

// The rules of a field that the value breaks: the same rules as the Vue layer.
public fun validateField(rule: FieldRule, value: JsonElement): List<RuneFieldRule> {
    val failed = mutableListOf<RuneFieldRule>()
    val number = numberOf(value)
    val text = (value as? JsonPrimitive)?.takeIf { it.isString && it.content != "" }?.content

    if (rule.required == true && isEmpty(value)) failed.add(RuneFieldRule.Required)
    if (number != null && rule.min != null && number < rule.min!!) failed.add(RuneFieldRule.Min)
    if (number != null && rule.max != null && number > rule.max!!) failed.add(RuneFieldRule.Max)
    if (text != null && rule.minDate != null && before(text, rule.minDate!!)) failed.add(RuneFieldRule.MinDate)
    if (text != null && rule.maxDate != null && before(rule.maxDate!!, text)) failed.add(RuneFieldRule.MaxDate)

    val step = rule.step

    if (number != null && step != null && step > 0 && !onStep(number, rule.min ?: 0.0, step)) failed.add(RuneFieldRule.Step)
    if (text != null && rule.minLength != null && text.length < rule.minLength!!) failed.add(RuneFieldRule.MinLength)
    if (text != null && rule.maxLength != null && text.length > rule.maxLength!!) failed.add(RuneFieldRule.MaxLength)
    if (text != null && rule.pattern != null && !fits(rule.pattern!!, text)) failed.add(RuneFieldRule.Pattern)

    return failed
}

// What to send for a field: null leaves it out.
internal fun valueToSend(rule: FieldRule, value: JsonElement): JsonElement? {
    if (rule.type == "toggle") return JsonPrimitive(value is JsonPrimitive && value.content == "true")
    if (rule.type == "number" || rule.type == "range") return numberOf(value)?.let { JsonPrimitive(it) }

    if (rule.multiple == true) {
        val list = when {
            value is JsonArray -> value
            isEmpty(value) -> JsonArray(emptyList())
            else -> JsonArray(listOf(value))
        }

        return if (list.isEmpty()) null else list
    }

    return if (isEmpty(value)) null else value
}

internal class FormEntry(
    val rule: () -> FieldRule?,
    val value: () -> JsonElement,
    val disabled: () -> Boolean,
    val requester: FocusRequester,
    val touch: () -> Unit,
    val place: Int,
    val focused: () -> Boolean,
) {
    // Enter in this field sends the form.
    var singleLine: Boolean = true
}

private val NO_ENTER = setOf(RuneInputKind.Toggle, RuneInputKind.Choice, RuneInputKind.File, RuneInputKind.Range, RuneInputKind.Color, RuneInputKind.LongText)

// The nearest component with `on.submit` above a field.
internal class FormScope {
    val entries = mutableListOf<FormEntry>()
    var busy by mutableStateOf(false)
    var answered by mutableStateOf<Map<String, Text>?>(null)
    var places = 0
}

internal suspend fun submitForm(scope: FormScope, send: suspend (Map<String, JsonElement>) -> tv.nomercy.rune.RunResult): tv.nomercy.rune.RunResult? {
    if (scope.busy) return null

    val given = scope.entries.filter { !it.disabled() && it.rule()?.name != null }
    val wrong = given.filter { entry -> entry.rule()?.let { validateField(it, entry.value()).isNotEmpty() } == true }

    if (wrong.isNotEmpty()) {
        wrong.forEach { it.touch() }

        runCatching { wrong.minBy { it.place }.requester.requestFocus() }

        return null
    }

    val values = linkedMapOf<String, JsonElement>()

    for (entry in given) {
        val rule = entry.rule() ?: continue

        valueToSend(rule, entry.value())?.let { values[rule.name] = it }
    }

    scope.busy = true

    try {
        return send(values)
    } finally {
        scope.busy = false
    }
}

public class RuneField internal constructor(private val rule: FieldRule?, private val translate: RuneTranslate, private val state: FieldState) {
    public val name: String? get() = rule?.name
    public val kind: RuneFieldKind get() = fieldKindOf(rule?.type)
    public val readOnly: Boolean get() = rule?.readOnly == true
    public val placeholder: String? get() = rule?.placeholder?.let(translate)
    public val text: String get() = state.text
    public val value: JsonElement get() = state.value
    public val invalid: Boolean get() = state.invalid()

    public val options: List<RuneChoice> get() =
        rule?.options.orEmpty().map { RuneChoice(it.value, translate(it.label), it.disabled == true) }

    public val errors: List<RuneFieldError> get() {
        val failed = rule?.let { validateField(it, state.value) }.orEmpty().map { RuneFieldError(it.id, null) }
        val server = state.server()

        return if (server == null) failed else failed + RuneFieldError("server", server)
    }

    // The user typed: the text of a text field.
    public fun writeText(text: String) {
        val kind = rule?.type
        val parsed: JsonElement =
            if (kind == "number" || kind == "range") text.toDoubleOrNull()?.let { JsonPrimitive(it) } ?: JsonNull else JsonPrimitive(text)

        state.set(text, parsed, commitAtOnce = false)
    }

    public fun write(value: JsonElement) {
        state.set((value as? JsonPrimitive)?.content ?: value.toString(), value, commitAtOnce = true)
    }

    public fun toggle() {
        write(JsonPrimitive(!(state.value is JsonPrimitive && (state.value as JsonPrimitive).content == "true")))
    }

    // A choice: with `multiple` it adds or removes the value.
    public fun select(value: String) {
        if (rule?.multiple != true) {
            write(JsonPrimitive(value))

            return
        }

        val now = (state.value as? JsonArray).orEmpty().map { (it as? JsonPrimitive)?.content }

        write(JsonArray((if (value in now) now - value else now + value).map { JsonPrimitive(it) }))
    }

    public fun commit() {
        state.commit()
    }

    internal fun info(): RuneFieldInfo? = rule?.let {
        RuneFieldInfo(
            it.name, kind.input, it.required == true, it.readOnly == true, it.multiple == true, placeholder, it.accept, it.min, it.max, it.minDate,
            it.maxDate, it.minLength, it.maxLength, it.pattern, it.step, state.invalid(), options,
        )
    }
}

private fun JsonArray?.orEmpty(): List<JsonElement> = this?.toList() ?: emptyList()

internal class FieldState(
    initial: JsonElement,
    private val rule: () -> FieldRule?,
    private val onChange: () -> Unit,
    private val serverText: () -> String?,
) {
    var text by mutableStateOf((initial as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content ?: "")
    var value: JsonElement by mutableStateOf(initial)
    var touched by mutableStateOf(false)
    var own by mutableStateOf<String?>(null)
    var dirty = false
    var focused = false

    fun server(): String? = own ?: serverText()

    fun invalid(): Boolean = server() != null || (touched && rule()?.let { validateField(it, value).isNotEmpty() } == true)

    fun set(text: String, value: JsonElement, commitAtOnce: Boolean) {
        this.text = text
        this.value = value
        touched = true
        own = null
        dirty = true

        if (commitAtOnce) commit()
    }

    fun commit() {
        if (!dirty) return

        dirty = false
        onChange()
    }
}

@Composable
internal fun rememberFieldState(
    rule: FieldRule?,
    translate: RuneTranslate,
    form: FormScope?,
    requester: FocusRequester,
    disabled: Boolean,
    onChange: () -> Unit,
): Pair<RuneField, FieldState> {
    val initial = rule?.value ?: JsonNull
    val serverText = { rule?.name?.let { name -> form?.answered?.get(name)?.let(translate) } }
    val state = remember(initial.toString()) { FieldState(initial, { rule }, onChange, serverText) }
    val latest = remember { arrayOf<Any?>(null, null) }

    latest[0] = rule
    latest[1] = disabled

    if (form != null) {
        val entry = remember(form) {
            FormEntry(
                rule = { latest[0] as FieldRule? },
                value = { state.value },
                disabled = { latest[1] == true },
                requester = requester,
                touch = { state.touched = true },
                place = form.places++,
                focused = { state.focused },
            )
        }

        entry.singleLine = fieldKindOf(rule?.type).input !in NO_ENTER

        DisposableEffect(form, entry) {
            form.entries.add(entry)
            onDispose { form.entries.remove(entry) }
        }
    }

    return RuneField(rule, translate, state) to state
}

// The value, rules and errors of a field. A kit takes `text` and `writeText`, or `value` and `write`.
@Composable
public fun rememberField(field: FieldRule?, translate: RuneTranslate = PlainTranslate, onChange: () -> Unit = {}): RuneField =
    rememberFieldState(field, translate, LocalFormScope.current, remember { FocusRequester() }, false, onChange).first

internal fun JsonObject.hasKey(name: String): Boolean = this[name] != null
