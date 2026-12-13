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
[Authorize]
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
            .WithA11yLabel("Add a product")
            .WithA11yDescription("Ask the shop owner to add a product.")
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
                title: "Focus group",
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

    // One input for every kind of value (FieldTypes), each with the rules that fit it. One of them cannot be changed.
    // TestGroup takes a tile and an input only (its [Accepts]); this slot and the list of the first one are the allowed case.
    [Slot("fields")]
    [UpdateOn<TestData>]
    public IComponent[] Fields() =>
    [
        Group(
                title: "Fields",
                Input("Name")
                    .AsField(
                        "name",
                        "Road",
                        field => field with
                        {
                            Type = FieldTypes.Text,
                            Placeholder = Words.Verbatim("Name of the road"),
                            Required = true,
                            MinLength = 2,
                            MaxLength = 20,
                            Pattern = "^[A-Za-z ]+$",
                        }
                    )
                    .WithOn(Triggers.Change, Open()),
                Input("Count").AsField("count", 3, field => field with { Type = FieldTypes.Number, Min = 1, Max = 10, Step = 0.5 }),
                Input("Day")
                    .AsField("day", "2026-01-15", field => field with { Type = FieldTypes.Date, MinDate = "2026-01-01", MaxDate = "2026-12-31" }),
                Input("Time").AsField("time", "09:30", field => field with { Type = FieldTypes.Time, MinDate = "08:00", MaxDate = "18:00" }),
                Input("Created")
                    .AsField(
                        "created",
                        "2026-01-15T09:30:00",
                        field => field with
                        {
                            Type = FieldTypes.DateTime,
                            ReadOnly = true,
                            MinDate = "2026-01-01T00:00:00",
                            MaxDate = "2026-12-31T23:59:00",
                        }
                    ),
                Input("Color").AsField("color", "#336699", field => field with { Type = FieldTypes.Color }),
                Input("Email").AsField("email", "name@example.com", field => field with { Type = FieldTypes.Email }),
                Input("Website").AsField("website", "https://example.com/", field => field with { Type = FieldTypes.Url }),
                Input("Secret").AsField("secret", value: null, field => field with { Type = FieldTypes.Password }),
                Input("Find").AsField("find", "road", field => field with { Type = FieldTypes.Search }),
                Input("Phone").AsField("phone", "+1 555 0100", field => field with { Type = FieldTypes.Phone }),
                Input("Enabled")
                    .AsField("enabled", value: true, field => field with { Type = FieldTypes.Toggle })
                    .WithRole(Roles.Checkbox)
                    .WithA11y(a11y => a11y with { Checked = true }),
                Input("Pick")
                    .AsField(
                        "pick",
                        new[] { "a" },
                        field => field with
                        {
                            Type = FieldTypes.Choice,
                            Multiple = true,
                            Options =
                            [
                                new() { Value = "a", Label = Words.Verbatim("First choice") },
                                new() { Value = "b", Label = Words.Verbatim("Second choice") },
                                new() { Value = "c", Label = Words.Verbatim("Third choice"), Disabled = true },
                            ],
                        }
                    ),
                Input("Upload").AsField("upload", value: null, field => field with { Type = FieldTypes.File, Accept = "image/*" }),
                Input("Volume").AsField("volume", 5, field => field with { Type = FieldTypes.Range, Min = 0, Max = 10, Step = 1 }),
                Input("Notes").AsField("notes", "First line", field => field with { Type = FieldTypes.LongText })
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
            .Request<AbilitiesPage>(id: "delete", method: nameof(Remove), body: null, "1")
            .WithTitle("Remove from favorites")
            .Destructive()
            .WithKey("delete");
}
