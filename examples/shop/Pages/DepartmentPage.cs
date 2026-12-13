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

// THE PAGE OF ONE DEPARTMENT: a long row that comes in parts.
//   GET /departments/garden                     the page, with the first part
//   GET /departments/garden/Products?after=24   the next part; the client asks it near the end of the row

[Page("departments/{id}", Title = "Department")]
[Authorize]
public class DepartmentPage(ShopStore shop) : PageController
{
    [Slot]
    [UpdateOn<Catalog>]
    public ShopRow Products(string id, string? after = null)
    {
        ProductPart part = shop.Department(id, after);

        return new ShopRow()
            .WithItems(part.Items.Select(product =>
                new ProductTile(product.Shows, Words.Verbatim(product.Name), product.Price).WithActions(ShopActions.Open(product))))
            .WithMoreAfter(part.After);
    }
}
