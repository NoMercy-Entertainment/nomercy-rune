// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace Rune.Examples.Shop;

// THE BUTTONS OF THE SHOP. Each one calls a write by its controller method: no address is typed.

public static class ShopActions
{
    /// <summary>Opens the page of one product.</summary>
    public static UiAction Open(Product product) =>
        UiActions.Navigate("open", PageLink.Of<ProductPage>(product.Id)).WithTitle("Open");

    /// <summary>Opens the page of one department.</summary>
    public static UiAction Open(Department department) =>
        UiActions.Navigate("open", PageLink.Of<DepartmentPage>(department.Id)).WithTitle("Open");

    /// <summary>A kind the app handles itself: it shares the product page. The server only names it.</summary>
    public static UiAction Share(Product product) =>
        new()
        {
            Id = "share",
            Title = new("Share"),
            Action = new() { Kind = "share", Target = PageLink.Of<ProductPage>(product.Id).OriginalString },
        };

    /// <summary>A like, as a toggle: liked, it runs the unlike.</summary>
    public static UiAction Like(Product product, bool isLiked) =>
        UiActions
            .Request<ProductPage>(id: "like", method: nameof(ProductPage.Like), body: new { value = true }, product.Id)
            .WithTitle("Add to favorites")
            .AsToggle(isLiked, UiActions.Request<ProductPage>(id: "unlike", method: nameof(ProductPage.Like), body: new { value = false }, product.Id));

    /// <summary>Takes a product out of the recently viewed row. The user says yes first.</summary>
    public static UiAction ForgetViewed(Product product) =>
        UiActions
            .Request<StorefrontPage>("forget_viewed", nameof(StorefrontPage.ForgetViewed), new { id = product.Id.ToString() })
            .WithTitle("Remove from recently viewed")
            .Destructive()
            .WithConfirm("Remove this product from recently viewed?");

    /// <summary>A wishlist toggle: in the wishlist, it runs the remove.</summary>
    public static UiAction Wishlist(Product product, bool isIn) =>
        UiActions
            .Request<WishlistController>(id: "add_to_wishlist", method: nameof(WishlistController.Add), body: null, product.Id)
            .WithTitle("Add to wishlist")
            .AsToggle(isIn, UiActions.Request<WishlistController>(id: "remove_from_wishlist", method: nameof(WishlistController.Remove), body: null, product.Id));

    public static UiAction AddToCart(Product product) =>
        UiActions.Request<CartPage>(id: "add_to_cart", method: nameof(CartPage.Add), body: null, product.Id).WithTitle("Add to cart").Primary();

    public static UiAction RemoveFromCart(Product product) =>
        UiActions
            .Request<CartPage>(id: "remove_from_cart", method: nameof(CartPage.Remove), body: null, product.Id)
            .WithTitle("Remove from cart")
            .Destructive();

    /// <summary>The submit of the new list form. The form sends its fields as the body.</summary>
    public static UiAction CreateList() =>
        UiActions.Request<ListsController>("create_list", nameof(ListsController.Create)).WithTitle("Create list");
}
