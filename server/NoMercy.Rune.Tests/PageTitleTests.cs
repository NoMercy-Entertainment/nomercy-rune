// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune.Tests.Pages;
using NoMercy.Rune.Tests.Support;

namespace NoMercy.Rune.Tests;

public sealed class PageTitleTests
{
    [Fact]
    public async Task WholePage_WhenASlotNamesThePage_SendsThatName()
    {
        PageAnswer answer = await PageAnswers.Of(new NamedRowsPage("The first shelf"));

        Assert.Equal(Words.Verbatim("The first shelf"), answer.Title);
    }

    [Fact]
    public async Task WholePage_WhenNoSlotNamesThePage_SendsTheDeclaredTitle()
    {
        PageAnswer answer = await PageAnswers.Of(new NamedRowsPage(name: null));

        Assert.Equal(new Text("Rows"), answer.Title);
    }
}
