// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Http;
using NoMercy.Rune.Tests.Pages;

namespace NoMercy.Rune.Tests;

public sealed class AskedThingTests
{
    private static string? PickFor(string query)
    {
        DefaultHttpContext http = new();
        http.Request.QueryString = new(query);
        RandomRowPage page = new() { ControllerContext = new() { HttpContext = http } };

        return page.Pick().Shows;
    }

    [Theory]
    [InlineData("?only=book%2F42", "book/42")]
    [InlineData("", RandomRowPage.OtherPick)]
    [InlineData("?after=24", RandomRowPage.OtherPick)]
    public void RandomPick_KnowsTheThingThatIsAskedAlone(string query, string shown) =>
        Assert.Equal(shown, PickFor(query));
}
