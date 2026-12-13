// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace Rune.Examples.Shop;

// THE TEXTS OF THE SHOP. The English text is the key; English needs no table.

public static class ShopTexts
{
    public static readonly IReadOnlyDictionary<string, string> Dutch = new Dictionary<string, string>
    {
        ["Shop"] = "Winkel",
        ["Product"] = "Product",
        ["Department"] = "Afdeling",
        ["Departments"] = "Afdelingen",
        ["Open"] = "Openen",
        ["Share"] = "Delen",
        ["Name"] = "Naam",
        ["Recently viewed"] = "Laatst bekeken",
        ["Remove from recently viewed"] = "Uit laatst bekeken halen",
        ["Remove this product from recently viewed?"] = "Dit product uit laatst bekeken halen?",
        ["Removed from recently viewed"] = "Uit laatst bekeken gehaald",
        ["Add to favorites"] = "Toevoegen aan favorieten",
        ["Added to favorites"] = "Toegevoegd aan favorieten",
        ["Removed from favorites"] = "Uit favorieten gehaald",
        ["Add to wishlist"] = "Op verlanglijst zetten",
        ["Added to wishlist"] = "Op verlanglijst gezet",
        ["Removed from wishlist"] = "Van verlanglijst gehaald",
        ["Your wishlist"] = "Je verlanglijst",
        ["Cart"] = "Winkelwagen",
        ["Your cart"] = "Je winkelwagen",
        ["Add to cart"] = "In winkelwagen",
        ["Remove from cart"] = "Uit winkelwagen halen",
        ["Removed from cart"] = "Uit winkelwagen gehaald",
        ["New list"] = "Nieuwe lijst",
        ["List created"] = "Lijst gemaakt",
    };
}
