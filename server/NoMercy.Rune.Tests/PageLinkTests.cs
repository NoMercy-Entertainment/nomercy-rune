// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune.Tests.Pages;

namespace NoMercy.Rune.Tests;

public sealed class PageLinkTests
{
    [Fact]
    public void Of_RouteValueWithARegexConstraint_ReadsTheValueByItsName()
    {
        Dictionary<string, object?> requested = new() { ["kind"] = "tv", ["id"] = 42 };

        Uri link = PageLink.Of(typeof(KindPage), requested);

        Assert.Equal("/tv/42", link.OriginalString);
    }

    [Fact]
    public void Of_IdsGivenInOrder_FillsTheConstrainedPart()
    {
        Uri link = PageLink.Of<KindPage>("movie", 7);

        Assert.Equal("/movie/7", link.OriginalString);
    }
}
