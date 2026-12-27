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

public sealed class SlotOrderTests
{
    private static async Task<string[]> SlotNamesOf(PageController page)
    {
        PageAnswer answer = await PageAnswers.Of(page);

        return [.. answer.Slots.Select(slot => slot.Link.Split('/')[^1])];
    }

    [Fact]
    public async Task WholePage_SlotsWithoutOrder_KeepsTheFileOrder()
    {
        string[] names = await SlotNamesOf(new PlainRowsPage());

        Assert.Equal(["Rows", "Footer"], names);
    }

    [Fact]
    public async Task WholePage_SlotWithALowerOrder_ComesBeforeTheSlotsOfItsBase()
    {
        string[] names = await SlotNamesOf(new HeadedRowsPage());

        Assert.Equal(["Head", "Rows", "Footer"], names);
    }
}
