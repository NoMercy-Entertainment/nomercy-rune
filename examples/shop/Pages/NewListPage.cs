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

// THE NEW LIST FORM: one input. Its submit calls ListsController.Create.

[Page("lists/new", Title = "New list")]
[Authorize]
public class NewListPage : PageController
{
    /// <summary>The longest name a list may have.</summary>
    public const int NameMaxLength = 100;

    [HttpGet]
    public Task<PageAnswer> Index() => Page(Details);

    [Slot]
    [UpdateOn<ShoppingList>]
    public ShopForm Details() =>
        new ShopForm()
            .WithTitle("New list")
            .WithFields(new ShopInput(new("Name")).AsField("name", value: null, field => field with { Required = true, MaxLength = NameMaxLength }))
            .WithOn(Triggers.Submit, ShopActions.CreateList());
}
