// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace Rune.Examples.Shop;

// THE KINDS OF DATA OF THE SHOP. Only their names matter: [UpdateOn<Wishlist>] on a slot, Changed<Wishlist>() in a write.

/// <summary>The products and departments the shop sells.</summary>
public sealed class Catalog;

/// <summary>The products the user looked at last.</summary>
public sealed class Viewed;

/// <summary>The products the user keeps for later.</summary>
public sealed class Wishlist;

/// <summary>The products the user is about to buy.</summary>
public sealed class Cart;

/// <summary>The lists the user made.</summary>
public sealed class ShoppingList;
