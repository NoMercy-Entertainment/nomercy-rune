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

// THE PAGE OF ONE PRODUCT, and its like.
//   GET  /products/2               the page
//   POST /products/2/like { value } one thing changed: every slot that shows product/2 is asked again

[Page("products/{id}", Title = "Product")]
[Authorize]
public class ProductPage(ShopStore shop) : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index(int id) => Page(Details);

    [HttpPost("like")]
    public Task<WriteAnswer> Like(int id, [FromBody] ProductLikeRequest body)
    {
        shop.Like(id, body.Value);

        return body.Value switch { true => Updated("Added to favorites", $"product/{id}"), false => Updated("Removed from favorites", $"product/{id}") };
    }

    [Slot]
    [UpdateOn<Catalog>, UpdateOn<Wishlist>, UpdateOn<Cart>]
    public ProductTile? Details(int id) =>
        shop.Find(id) switch
        {
            Product product => new ProductTile(product.Shows, Words.Verbatim(product.Name), product.Price)
                .WithActions(ShopActions.AddToCart(product), ShopActions.Wishlist(product, shop.InWishlist(product.Id)))
                .WithMenu(ShopActions.Like(product, shop.IsLiked(product.Id))),
            _ => null
        };
}
