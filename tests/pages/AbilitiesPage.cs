// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Rune;

namespace Rune.Tests;

// THE ABILITIES PAGE. One slot for each group of abilities, built with plain test components only.
// Each answer proves its abilities are on the wire. The list is abilities.tsv; tools/check-abilities.mjs reads both.

/// <summary>The data of this page: the name of the change that refreshes its slots.</summary>
public sealed record TestData;

[Page("abilities")]
[Authorize(Policy = "MediaAccess")]
public class AbilitiesPage : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page(Interactions, A11y, FocusRules, Fields, Actions);

    // A write for the delete key and the buttons to call. It changes nothing.
    [HttpDelete("items/{id}")]
    public Task<WriteAnswer> Remove(string id) => Done("Item removed");

    // ---- THE SLOTS ----

    // Every trigger a tile can have, and a list that asks for more near its end.
    [Slot("interactions")]
    [UpdateOn<TestData>]
    public IComponent[] Interactions() =>
    [
        Tile("item/1", "First tile")
            .WithOn(Triggers.Press, Open())
            .WithOn(Triggers.LongPress, Open())
            .WithOn(Triggers.Secondary, Open())
            .WithOn(Triggers.Key("delete"), Delete())
            .WithOn(Triggers.Swipe("left"), Delete())
            .WithOn(Triggers.Hover, Open())
            .WithOn(Triggers.Visible, Open())
            .WithOn(Triggers.Focus, Open())
            .WithOn(Triggers.Blur, Open())
            .WithOn(Triggers.Drag, Open())
            .WithOn(Triggers.Drop, Open()),
        Group("First list", Tile("item/2", "Second tile"), Tile("item/3", "Third tile"))
            .WithOn(Triggers.NearEnd, Open()),
    ];

    // What a screen reader says: a role, a label, a description, a state, a level, a live area, a label from another component.
    [Slot("accessibility")]
    [UpdateOn<TestData>]
    public IComponent[] A11y() =>
    [
        Tile("item/1", "First tile")
            .WithRole(Roles.Button)
            .WithA11yLabel("Add library")
            .WithA11yDescription("Ask the server owner to add a library.")
            .WithA11y(a11y => a11y with { Selected = true })
            .WithOn(Triggers.Press, Open()),
        Tile("item/2", "Second tile").WithId("heading").WithRole(Roles.Heading).WithA11y(a11y => a11y with { Level = 2 }),
        Tile("item/3", "Third tile").WithRole(Roles.Status).WithA11y(a11y => a11y with { Live = "polite" }),
        Tile("item/4", "Fourth tile").WithRole(Roles.Link).WithA11y(a11y => a11y with { LabelledBy = "heading" }),
        Tile("item/5", "Fifth tile").WithA11y(a11y => a11y with
        {
            Checked = true,
            Expanded = false,
            Disabled = true,
            Busy = true,
            Current = true,
            Hidden = true,
        }),
    ];

    // Where focus goes: a group with an entry, and a dialog that holds focus and gives it back.
    [Slot("focus")]
    [UpdateOn<TestData>]
    public IComponent[] FocusRules() =>
    [
        Group(
                "Focus group",
                Tile("item/1", "First tile").Focusable().AsFocusEntry(),
                Tile("item/2", "Second tile").Focusable().WithFocus(focus => focus with { Order = 2 }),
                Tile("item/3", "Third tile").Focusable()
            )
            .AsFocusGroup(),
        Group("Dialog", Tile("item/4", "Fourth tile").Focusable())
            .WithRole(Roles.Dialog)
            .TrapsFocus()
            .WithFocus(focus => focus with { Restore = true }),
    ];

    // Three values: a text with rules, a number with limits, a checked value.
    [Slot("fields")]
    [UpdateOn<TestData>]
    public IComponent[] Fields() =>
    [
        Group(
                "Fields",
                Input("Name")
                    .AsField("name", "Road", field => field with { Required = true, MinLength = 2, MaxLength = 20, Pattern = "^[A-Za-z ]+$" })
                    .WithOn(Triggers.Change, Open()),
                Input("Count").AsField("count", 3, field => field with { Min = 1, Max = 10 }),
                Input("Enabled").AsField("enabled", true).WithRole(Roles.Checkbox).WithA11y(a11y => a11y with { Checked = true })
            )
            .WithOn(Triggers.Submit, Open()),
    ];

    // A tile with a button that is not available now, and a button that a key runs.
    // The timer rule is here because no other reference slot asks to be replaced on a timer.
    [Slot("actions")]
    [UpdateOn<TestData>]
    [UpdateOn(When.Interval, 5000)]
    public IComponent[] Actions() =>
    [
        Tile("item/1", "First tile").WithActions(Open().Disabled(), Delete()),
    ];

    // ---- THE PIECES ----

    private static TestTile Tile(string thing, string title) => new(thing, Words.Verbatim(title));

    private static TestInput Input(string title) => new(Words.Verbatim(title));

    private static TestGroup Group(string title, params IComponent[] items) =>
        new TestGroup().WithTitle(Words.Verbatim(title)).WithItems(items);

    private static UiAction Open() => UiActions.Navigate("open", PageLink.Of<AbilitiesPage>()).WithTitle("More info");

    private static UiAction Delete() =>
        UiActions
            .Request<AbilitiesPage>("delete", nameof(Remove), null, "1")
            .WithTitle("Remove from favorites")
            .Destructive()
            .WithKey("delete");
}
