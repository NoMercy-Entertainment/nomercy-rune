// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;

namespace NoMercy.Components;

// WHAT A GRID AND A LIST SHARE: a title, the items, and the way a long list comes in parts.
//
// A LONG LIST COMES IN PARTS. One system for every list:
//
//   Component.Grid().WithItems(firstCards).WithMoreAfter("9124")
//
//   the answer has   next: "/libraries/01HMOVIES/Titles?after=9124"
//   the client asks that address when the user gets near the end, and adds the items it gets.
//   no "next" in the answer: that was the last part.

/// <summary>Behind the scenes: what the library needs to give a list the address of its next part.</summary>
internal interface IHasNext
{
    string? After { get; }
    void SetNext(Uri next);
}

public abstract class ItemList<TSelf> : Component<TSelf>, IHasNext
    where TSelf : ItemList<TSelf>
{
    // 1. THE SCHEMA

    public Text? Title { get; private set; }

    public IReadOnlyList<NmComponent> Items { get; private set; } = [];

    /// <summary>The address of the next part of this list. Not there: this was the last part.</summary>
    public Uri? Next { get; private set; }

    protected override IEnumerable<NmComponent> Children => Items;

    // 2. THE OPTIONS

    /// <summary>A translated title. The English text is the translation key.</summary>
    public TSelf WithTitle([ConstantExpected] string key, object? values = null) => With(() => Title = new(key, values));

    /// <summary>The items. An item that is null, or has nothing to show, is skipped.</summary>
    public TSelf WithItems(IEnumerable<IComponent?> items) =>
        With(() => Items = [.. items.Select(item => item?.Build()).OfType<NmComponent>()]);

    /// <summary>
    /// There is more after this item. The library makes the address from the slot: nobody types it.
    /// Null: there is no more.
    /// </summary>
    public TSelf WithMoreAfter(string? after) => With(() => _after = after);

    // 3. THE DEFAULTS: no buttons, no menu. A list without items is left out.

    protected override bool IsEmpty => Items.Count == 0;

    // ---- Behind the scenes ----

    private string? _after;

    string? IHasNext.After => _after;

    void IHasNext.SetNext(Uri next) => Next = next;
}
