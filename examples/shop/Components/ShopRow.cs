// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using NoMercy.Rune;

namespace Rune.Examples.Shop;

// A ROW OF TILES. A long row comes in parts: WithMoreAfter("24") gives the answer a "next" address.
// A row without tiles is left out.

public sealed class ShopRow : Component<ShopRow>, IHasNext
{
    public override string Type => "ShopRow";

    // 1. THE SCHEMA

    public Text? Title { get; private set; }

    [Accepts(typeof(ProductTile))]
    public IReadOnlyList<ComponentData> Items { get; private set; } = [];

    /// <summary>The address of the next part of this row. Not there: this was the last part.</summary>
    public Uri? Next { get; private set; }

    protected override IEnumerable<ComponentData> Children => Items;

    // 2. THE OPTIONS

    public ShopRow WithTitle([ConstantExpected] string key) => With(() => Title = new(key));

    public ShopRow WithItems(IEnumerable<ProductTile> items) =>
        With(() => Items = [.. items.Select(item => item.Build()).OfType<ComponentData>()]);

    /// <summary>There is more after this item. The library makes the address from the slot. Null: no more.</summary>
    public ShopRow WithMoreAfter(string? after) => With(() => _after = after);

    // 3. THE DEFAULTS

    protected override Text? DefaultLabel => Title;

    protected override bool IsEmpty => Items.Count == 0;

    // ---- Behind the scenes ----

    private string? _after;

    string? IHasNext.After => _after;

    void IHasNext.SetNext(Uri next) => Next = next;
}
