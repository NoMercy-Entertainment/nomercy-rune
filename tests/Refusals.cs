// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace Rune.Tests;

// What the engine must refuse, with plain test components. The dev server runs these after it saves the answers
// and stops with an error when one is not refused, so the reference check fails on it.
public static class Refusals
{
    /// <summary>One line for each check: what was refused, or what was wrongly accepted.</summary>
    public static IReadOnlyList<(bool Ok, string Line)> Run() =>
    [
        Refused(
            "a child a parent does not take",
            () => new TestGroup().WithItems(new TestGroup().WithItems(new TestTile("item/1", Words.Verbatim("Tile")))).Build()
        ),
        Refused("minDate on a number field", () => new TestInput(Words.Verbatim("Count")).AsField("count", 3, field => field with { Type = FieldTypes.Number, MinDate = "2026-01-01" })),
        Refused("maxDate on a field with no type", () => new TestInput(Words.Verbatim("Name")).AsField("name", "x", field => field with { MaxDate = "2026-01-01" })),
        Refused("min on a date field", () => new TestInput(Words.Verbatim("Day")).AsField("day", value: null, field => field with { Type = FieldTypes.Date, Min = 1 })),
        Refused("max on a time field", () => new TestInput(Words.Verbatim("Time")).AsField("time", value: null, field => field with { Type = FieldTypes.Time, Max = 1 })),
        Accepted("a tile and an input in a group", () => new TestGroup().WithItems(new TestTile("item/1", Words.Verbatim("Tile")), new TestInput(Words.Verbatim("Input"))).Build()),
        Accepted("minDate and maxDate on a dateTime", () => new TestInput(Words.Verbatim("At")).AsField("at", value: null, field => field with { Type = FieldTypes.DateTime, MinDate = "2026-01-01T00:00:00", MaxDate = "2026-12-31T00:00:00" })),
    ];

    private static (bool Ok, string Line) Refused(string what, Func<object?> action)
    {
        try
        {
            action();
            return (false, $"NOT REFUSED  {what}");
        }
        catch (InvalidOperationException refusal)
        {
            return (true, $"refused  {what}: {refusal.Message}");
        }
    }

    private static (bool Ok, string Line) Accepted(string what, Func<object?> action)
    {
        try
        {
            action();
            return (true, $"accepted  {what}");
        }
        catch (InvalidOperationException refusal)
        {
            return (false, $"REFUSED  {what}: {refusal.Message}");
        }
    }
}
