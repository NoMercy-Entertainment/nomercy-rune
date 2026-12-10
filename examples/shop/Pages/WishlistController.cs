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

namespace Rune.Examples.Shop;

// THE WISHLIST WRITES. Not a page, so a ComponentController.
// Both answer Changed<Wishlist>: every slot with [UpdateOn<Wishlist>] is asked again.

[ApiController]
[Route("api/v{version:apiVersion}/wishlist")]
[Authorize]
public class WishlistController(ShopStore shop) : ComponentController
{
    [HttpPost("{id:int}")]
    public Task<WriteAnswer> Add(int id)
    {
        shop.AddToWishlist(id);

        return Changed<Wishlist>("Added to wishlist");
    }

    [HttpDelete("{id:int}")]
    public Task<WriteAnswer> Remove(int id)
    {
        shop.RemoveFromWishlist(id);

        return Changed<Wishlist>("Removed from wishlist");
    }
}
