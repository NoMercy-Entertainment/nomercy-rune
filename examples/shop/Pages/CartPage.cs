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

// THE CART, and its writes.
//   POST   /cart/4   one more in the cart: every slot with [UpdateOn<Cart>] is asked again
//   DELETE /cart/4   the tile leaves every slot with [UpdateOn<Cart>]; no slot is asked again

[Page("cart", Title = "Cart")]
[Authorize]
public class CartPage(ShopStore shop) : PageController
{
    [HttpPost("{productId:int}")]
    public Task<WriteAnswer> Add(int productId)
    {
        shop.AddToCart(productId);

        return Changed<Cart>("Added to cart");
    }

    [HttpDelete("{productId:int}")]
    public Task<WriteAnswer> Remove(int productId)
    {
        shop.RemoveFromCart(productId);

        return Removed<Cart>("Removed from cart", $"product/{productId}");
    }

    [Slot]
    [UpdateOn<Cart>]
    public ShopRow Items() =>
        new ShopRow()
            .WithTitle("Your cart")
            .WithItems(shop.InCart().Select(product =>
                new ProductTile(product.Shows, Words.Verbatim(product.Name), product.Price).WithMenu(ShopActions.RemoveFromCart(product))));
}
