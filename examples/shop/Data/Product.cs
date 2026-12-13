// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace Rune.Examples.Shop;

/// <summary>One product. Shows: "product/7", the value a change names.</summary>
public sealed record Product(int Id, string Name, string Price)
{
    public string Shows => $"product/{Id}";
}

/// <summary>One department of the shop: "garden".</summary>
public sealed record Department(string Id, string Name)
{
    public string Shows => $"department/{Id}";
}

/// <summary>One part of a long list. After: the last product of this part when there is more; null at the end.</summary>
public sealed record ProductPart(IReadOnlyList<Product> Items, string? After);
