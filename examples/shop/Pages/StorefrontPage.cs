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

// THE STOREFRONT. Each slot says when the client asks it again:
//   featured     each time the page is shown, on a timer, and when the Catalog changes
//   recent       each time the page is shown, and when Viewed changes; one tile leaves on its own
//   departments  when the Catalog changes
//   wishlist     when the Wishlist changes

[Page("shop", Title = "Shop")]
[Authorize]
public class StorefrontPage(ShopStore shop) : PageController
{
    /// <summary>How often the featured slot is asked again, in milliseconds.</summary>
    public const int FeaturedRefreshMs = 60_000;

    [HttpGet]
    public Task<PageAnswer> Index() => Page(Featured, Recent, Departments, Saved);

    // DELETE /shop/viewed { id }. The tile leaves every slot with [UpdateOn<Viewed>]; no slot is asked again.
    [HttpDelete("viewed")]
    public Task<WriteAnswer> ForgetViewed([FromBody] ProductRequest body)
    {
        int id = int.Parse(body.Id);
        shop.ForgetViewed(id);

        return Removed<Viewed>("Removed from recently viewed", $"product/{id}");
    }

    // ---- THE SLOTS ----

    [Slot("featured")]
    [UpdateOn(When.PageLoad), UpdateOn(When.Interval, FeaturedRefreshMs), UpdateOn<Catalog>]
    public ProductTile? Featured() =>
        shop.Featured() switch
        {
            Product product => Tile(product).WithActions(ShopActions.Open(product), ShopActions.AddToCart(product)),
            _ => null
        };

    [Slot("recent")]
    [UpdateOn(When.PageLoad), UpdateOn<Viewed>]
    public ShopRow Recent() =>
        new ShopRow()
            .WithTitle("Recently viewed")
            .WithItems(shop.Viewed().Select(product =>
                Tile(product)
                    .WithActions(ShopActions.Share(product))
                    .WithMenu(ShopActions.Like(product, shop.IsLiked(product.Id)), ShopActions.ForgetViewed(product))));

    [Slot("departments")]
    [UpdateOn<Catalog>]
    public ShopRow Departments() =>
        new ShopRow()
            .WithTitle("Departments")
            .WithItems(shop.Departments.Select(department =>
                new ProductTile(department.Shows, Words.Verbatim(department.Name)).WithActions(ShopActions.Open(department))));

    [Slot("wishlist")]
    [UpdateOn<Wishlist>]
    public ShopRow Saved() =>
        new ShopRow()
            .WithTitle("Your wishlist")
            .WithItems(shop.InWishlist().Select(product => Tile(product).WithActions(ShopActions.Wishlist(product, isIn: true))));

    private static ProductTile Tile(Product product) => new(product.Shows, Words.Verbatim(product.Name), product.Price);
}
