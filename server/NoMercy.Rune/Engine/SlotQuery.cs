// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Http;

namespace NoMercy.Rune.Engine;

/// <summary>Behind the scenes: which part of a slot a request asks. These names are no part of the slot's address.</summary>
/// <param name="AfterCursor">The cursor of a list: the part after this item. Null: the first part.</param>
/// <param name="OnlyThing">The thing asked alone: "book/42". Null: everything in the slot.</param>
internal sealed record SlotQuery(string? AfterCursor, string? OnlyThing)
{
    public const string After = "after";
    public const string Only = "only";

    public static SlotQuery Of(HttpContext http) => new(ValueOf(http, After), ValueOf(http, Only));

    public static string With(string link, string name, string value)
    {
        char joiner = link.Contains('?') switch
        {
            true => '&',
            false => '?',
        };

        return $"{link}{joiner}{name}={Uri.EscapeDataString(value)}";
    }

    private static string? ValueOf(HttpContext http, string name) =>
        http.Request.Query[name].ToString() switch
        {
            "" => null,
            string value => value,
        };
}
