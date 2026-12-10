// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace Rune.Examples.Shop;

// ONE TILE OF THE SHOP: a product or a department, with its title and, for a product, its price.

public sealed class ProductTile(string thing, Text title, string? price = null) : Component<ProductTile>
{
    public override string Type => "ProductTile";

    // 1. THE SCHEMA

    public Text Title => title;

    public string? Price => price;

    /// <summary>The thing this tile shows: "product/7".</summary>
    public override string? Shows => thing;

    // 3. THE DEFAULTS: a tile is called by its title.

    protected override Text? DefaultLabel => title;
}
