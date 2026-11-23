// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.requestFocus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.serialization.json.JsonPrimitive
import tv.nomercy.rune.FieldRule

private const val GROUP = "/abilities/fields#TestGroup"
private val SUFFIX = listOf("name", "count", "day", "time", "created", "color", "email", "website", "secret", "find", "phone", "enabled", "pick", "upload", "volume", "notes")

private fun idOf(name: String): String = "$GROUP/TestInput" + SUFFIX.indexOf(name).let { if (it == 0) "" else "~${it + 1}" }

private fun mountFields(block: ComposeUiTest.(Page) -> Unit) = mountPage(pageOf(Slots.fields), block = block)

private fun ComposeUiTest.field(name: String) = node(idOf(name)).fetchSemanticsNode().config.getOrNull(RuneSemantics.Field)
private fun ComposeUiTest.errorsOf(name: String): String = SemanticsText(node("errors:$name"))
private fun ComposeUiTest.valueOf(name: String): String = SemanticsText(node("value:$name"))
private fun ComposeUiTest.fillAndLeave(name: String, text: String, page: Page) {
    node(idOf(name)).requestFocus()
    node(idOf(name)).performTextReplacement(text)
    page.host.clearFocus()
    waitForIdle()
}

private fun SemanticsText(interaction: androidx.compose.ui.test.SemanticsNodeInteraction): String =
    interaction.fetchSemanticsNode().config.getOrNull(androidx.compose.ui.semantics.SemanticsProperties.Text)?.joinToString("") { it.text } ?: ""

class FieldsTest {
    @Test
    fun `field_name_ the name of the value is on the node`() = mountFields {
        assertEquals("name", field("name")?.name)
    }

    @Test
    fun `field_value_ the value starts as the answer says and follows what the user types`() = mountFields { page ->
        assertEquals("value=\"Road\"", valueOf("name"))
        assertEquals("value=3", valueOf("count"))
        assertEquals("value=true", valueOf("enabled"))
        assertEquals("value=[\"a\"]", valueOf("pick"))

        fillAndLeave("name", "Roadster", page)

        assertEquals("value=\"Roadster\"", valueOf("name"))
    }

    @Test
    fun `field_required_ the flag is on the node and an empty value is an error`() = mountFields { page ->
        assertEquals(true, field("name")?.required)
        assertEquals("errors=", errorsOf("name"))

        fillAndLeave("name", "", page)

        assertTrue("required" in errorsOf("name"))
        assertEquals(true, field("name")?.invalid)
    }

    @Test
    fun `field_min_ a smaller number is an error`() = mountFields { page ->
        assertEquals(1.0, field("count")?.min)

        fillAndLeave("count", "0", page)
        assertEquals("errors=min", errorsOf("count"))

        fillAndLeave("count", "5", page)
        assertEquals("errors=", errorsOf("count"))
    }

    @Test
    fun `field_max_ a larger number is an error`() = mountFields { page ->
        assertEquals(10.0, field("count")?.max)

        fillAndLeave("count", "11", page)
        assertEquals("errors=max", errorsOf("count"))
    }

    @Test
    fun `field_minDate_ an earlier day, time or dateTime is an error`() = mountFields { page ->
        assertEquals("2026-01-01", field("day")?.minDate)

        fillAndLeave("day", "2025-12-31", page)
        assertEquals("errors=minDate", errorsOf("day"))

        assertEquals(listOf("minDate"), validateField(FieldRule(name = "time", minDate = "08:00"), JsonPrimitive("07:59")).map { it.id })
        assertEquals(emptyList(), validateField(FieldRule(name = "at", minDate = "2026-01-15T09:30"), JsonPrimitive("2026-01-15T09:30:00")))
    }

    @Test
    fun `field_maxDate_ a later day, time or dateTime is an error`() = mountFields { page ->
        fillAndLeave("day", "2027-01-01", page)
        assertEquals("errors=maxDate", errorsOf("day"))

        assertEquals(listOf("maxDate"), validateField(FieldRule(name = "time", maxDate = "18:00"), JsonPrimitive("18:01")).map { it.id })
        assertEquals(emptyList(), validateField(FieldRule(name = "time", maxDate = "18:00"), JsonPrimitive("18:00")))
    }

    @Test
    fun `field_minLength_ a shorter text is an error`() = mountFields { page ->
        assertEquals(2L, field("name")?.minLength)

        fillAndLeave("name", "a", page)
        assertEquals("errors=minLength", errorsOf("name"))
    }

    @Test
    fun `field_maxLength_ a longer text is an error`() = mountFields {
        assertEquals(20L, field("name")?.maxLength)
        assertEquals(listOf("maxLength"), validateField(FieldRule(name = "name", maxLength = 20), JsonPrimitive("a".repeat(21))).map { it.id })
        assertEquals(emptyList(), validateField(FieldRule(name = "name", maxLength = 20), JsonPrimitive("a".repeat(20))))
    }

    @Test
    fun `field_pattern_ text that does not fit is an error`() = mountFields { page ->
        fillAndLeave("name", "Road 9", page)
        assertEquals("errors=pattern", errorsOf("name"))

        fillAndLeave("name", "Road", page)
        assertEquals("errors=", errorsOf("name"))
    }

    @Test
    fun `field_step_ a number between the steps is an error`() = mountFields { page ->
        fillAndLeave("count", "3.3", page)
        assertEquals("errors=step", errorsOf("count"))

        fillAndLeave("count", "3.5", page)
        assertEquals("errors=", errorsOf("count"))
    }

    @Test
    fun `field_multiple_ a choice with the flag takes more than one value`() = mountFields {
        assertEquals(true, field("pick")?.multiple)

        node("option:pick:b").performClick()
        waitForIdle()

        assertEquals("value=[\"a\",\"b\"]", valueOf("pick"))
    }

    @Test
    fun `field_readOnly_ the value is shown and the flag is on the node`() = mountFields {
        assertEquals(true, field("created")?.readOnly)
        assertEquals(false, field("name")?.readOnly)
    }

    @Test
    fun `field_placeholder_ the hint is on the node`() = mountFields {
        assertEquals("Name of the road", field("name")?.placeholder)
    }

    @Test
    fun `field_options_ the options are given with their words and their disabled flag`() = mountFields {
        val options = field("pick")?.options.orEmpty()

        assertEquals(listOf("First choice", "Second choice", "Third choice"), options.map { it.label })
        assertEquals(listOf(false, false, true), options.map { it.disabled })
    }

    @Test
    fun `field_accept_ the kinds of file are on the node`() = mountFields {
        assertEquals("image/*", field("upload")?.accept)
    }

    @Test
    fun `field_type_ a type of the app that the layer does not know is one line of text`() {
        assertEquals(RuneInputKind.Text, fieldKindOf("custom").input)
        assertEquals(RuneInputKind.Text, fieldKindOf(null).input)
    }

    private fun kind(name: String, expected: RuneInputKind) = mountFields {
        assertEquals(expected, field(name)?.kind)
    }

    @Test fun `field_type_text_ one line of text`() = kind("name", RuneInputKind.Text)

    @Test fun `field_type_number_ a number`() = kind("count", RuneInputKind.Number)

    @Test fun `field_type_date_ a day`() = kind("day", RuneInputKind.Date)

    @Test fun `field_type_time_ a time`() = kind("time", RuneInputKind.Time)

    @Test fun `field_type_dateTime_ a day and a time`() = kind("created", RuneInputKind.DateTime)

    @Test fun `field_type_color_ a color`() = kind("color", RuneInputKind.Color)

    @Test fun `field_type_email_ an address`() = kind("email", RuneInputKind.Email)

    @Test fun `field_type_url_ a web address`() = kind("website", RuneInputKind.Url)

    @Test fun `field_type_password_ a secret`() = kind("secret", RuneInputKind.Password)

    @Test fun `field_type_search_ words to look for`() = kind("find", RuneInputKind.Search)

    @Test fun `field_type_phone_ a phone number`() = kind("phone", RuneInputKind.Phone)

    @Test fun `field_type_toggle_ on or off`() = kind("enabled", RuneInputKind.Toggle)

    @Test fun `field_type_choice_ a choice`() = kind("pick", RuneInputKind.Choice)

    @Test fun `field_type_file_ a file`() = kind("upload", RuneInputKind.File)

    @Test fun `field_type_range_ a number on a scale`() = kind("volume", RuneInputKind.Range)

    @Test fun `field_type_longText_ text of more lines`() = kind("notes", RuneInputKind.LongText)

    @Test
    fun `trigger_change_ a changed value runs the action`() = mountFields { page ->
        fillAndLeave("name", "Lane", page)
        waitForTrigger(page, "change")
    }

    @Test
    fun `trigger_submit_ sending the form runs the action`() = mountFields { page ->
        enter("name")
        waitForTrigger(page, "submit")
    }

    @Test
    fun `errors_ a text for a wrong field is put on the field of that name`() {
        val send = jsonObject("""{"kind":"request","target":"/music/playlists","method":"POST"}""")
        val answer = withProps(Slots.fields, GROUP, mapOf("on" to jsonObject("""{"submit":$send}""")))

        mountPage(pageOf(answer), mapOf("POST /music/playlists" to Route(422, emptyNameAnswer))) { page ->
            enter("name")
            waitUntil(5_000) { "server" in errorsOf("name") }

            // A problem's detail is plain text in the user's language (RFC 9457): it is shown, not translated.
            assertEquals("message=Give the playlist a name", SemanticsText(node("message:name")))
            assertEquals("errors=", errorsOf("count"))
            assertEquals(1, page.sent("POST", "/music/playlists").size)
        }
    }
}

private fun ComposeUiTest.enter(name: String) {
    node(idOf(name)).requestFocus()
    node(idOf(name)).performKeyInput { keyDown(Key.Enter); keyUp(Key.Enter) }
    waitForIdle()
}
