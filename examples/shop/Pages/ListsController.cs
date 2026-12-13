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

// THE WRITE OF THE NEW LIST FORM. The server checks the value; the form in the app is never the check.
//   POST /lists { name }   a name: Changed<ShoppingList>. No name: a problem with an error on "name".

[ApiController]
[Route("api/v{version:apiVersion}/lists")]
[Authorize]
public class ListsController(ShopStore shop) : ComponentController
{
    [HttpPost]
    public async Task<ActionResult<WriteAnswer>> Create(ListRequest body)
    {
        if (string.IsNullOrWhiteSpace(body.Name))
            return Invalid("The list was not created", "name", "Give the list a name");

        shop.CreateList(body.Name);

        return await Changed<ShoppingList>("List created");
    }
}
