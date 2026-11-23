// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.performClick
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val ID = "/abilities/accessibility#"
private const val FIRST = "${ID}TestTile:item/1"
private const val HEADING = "${ID}heading"
private const val STATUS = "${ID}TestTile:item/3"
private const val LINK = "${ID}TestTile:item/4"
private const val STATES = "${ID}TestTile:item/5"

private fun mountA11y(block: ComposeUiTest.(Page) -> Unit) = mountPage(pageOf(Slots.accessibility), block = block)

private fun ComposeUiTest.config(id: String) = node(id).fetchSemanticsNode().config

class A11yTest {
    @Test
    fun `a11y_role_ the role is on the node, the contract word in the custom key`() = mountA11y {
        assertEquals(Role.Button, config(FIRST).getOrNull(SemanticsProperties.Role))
        assertEquals("button", config(FIRST).getOrNull(RuneSemantics.Role))
        assertEquals("heading", config(HEADING).getOrNull(RuneSemantics.Role))
        assertEquals("status", config(STATUS).getOrNull(RuneSemantics.Role))
        assertEquals("link", config(LINK).getOrNull(RuneSemantics.Role))
        assertTrue(config(HEADING).contains(SemanticsProperties.Heading))
    }

    @Test
    fun `a11y_label_ the label goes through translate`() = mountA11y {
        assertEquals(listOf("t:Add library"), config(FIRST).getOrNull(SemanticsProperties.ContentDescription))
    }

    @Test
    fun `a11y_description_ the description goes through translate`() = mountA11y {
        assertEquals("t:Ask the server owner to add a library.", config(FIRST).getOrNull(RuneSemantics.Description))
    }

    @Test
    fun `a11y_level_ the heading level is on the node`() = mountA11y {
        assertEquals(2, config(HEADING).getOrNull(RuneSemantics.Level))
    }

    @Test
    fun `a11y_selected_ the selected state is on the node`() = mountA11y {
        assertEquals(true, config(FIRST).getOrNull(SemanticsProperties.Selected))
    }

    @Test
    fun `a11y_checked_ the checked state is on the node`() = mountA11y {
        assertEquals(ToggleableState.On, config(STATES).getOrNull(SemanticsProperties.ToggleableState))
    }

    @Test
    fun `a11y_expanded_ a state that is false is still on the node`() = mountA11y {
        assertEquals(false, config(STATES).getOrNull(RuneSemantics.Expanded))
    }

    @Test
    fun `a11y_disabled_ the disabled state is on the node and no trigger runs`() = mountA11y { page ->
        assertTrue(config(STATES).contains(SemanticsProperties.Disabled))

        val answer = withProps(Slots.interactions, "/abilities/interactions#TestTile:item/1", mapOf("a11y" to jsonObject("""{"label":"First tile","disabled":true}""")))

        mountPage(pageOf(answer)) { other ->
            node("/abilities/interactions#TestTile:item/1").performClick()
            waitForIdle()

            assertEquals(emptyList(), other.triggers)
        }

        assertEquals(emptyList(), page.triggers)
    }

    @Test
    fun `a11y_busy_ the busy state is on the node`() = mountA11y {
        assertEquals(true, config(STATES).getOrNull(RuneSemantics.Busy))
    }

    @Test
    fun `a11y_current_ the current state is on the node`() = mountA11y {
        assertEquals(true, config(STATES).getOrNull(RuneSemantics.Current))
    }

    @Test
    fun `a11y_hidden_ the hidden state is on the node, the node is left out for a screen reader`() = mountA11y {
        assertEquals(true, config(STATES).getOrNull(RuneSemantics.Hidden))
        assertTrue(config(STATES).contains(SemanticsProperties.HideFromAccessibility))
    }

    @Test
    fun `a11y_live_ the live setting is on the node`() = mountA11y {
        assertEquals(LiveRegionMode.Polite, config(STATUS).getOrNull(SemanticsProperties.LiveRegion))
    }

    @Test
    fun `a11y_labelledBy_ the name of another component points at its node`() = mountA11y {
        val target = config(LINK).getOrNull(RuneSemantics.LabelledBy)

        assertEquals(HEADING, target)
        node(target ?: "").assertExists()
    }

    @Test
    fun `a11y_role_ a component without a state has no state property`() = mountA11y {
        assertNull(config(HEADING).getOrNull(RuneSemantics.Expanded))
        assertNull(config(HEADING).getOrNull(SemanticsProperties.ToggleableState))
    }
}
