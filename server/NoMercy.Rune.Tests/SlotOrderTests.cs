// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using NoMercy.Rune.Engine;
using NoMercy.Rune.Tests.Pages;

namespace NoMercy.Rune.Tests;

public sealed class SlotOrderTests
{
    private static readonly ClientInfo Client = new(
        new("", new HashSet<string>()),
        new(Screen.Desktop, Input.Pointer, new HashSet<string>()),
        "en",
        "US"
    );

    private static async Task<string[]> SlotNamesOf(PageController page)
    {
        page.ControllerContext = new()
        {
            HttpContext = new DefaultHttpContext
            {
                RequestServices = new ServiceCollection().BuildServiceProvider(),
            },
            RouteData = new(),
        };
        PageAnswer answer = await new PageRenderer(Client).WholePage(
            page,
            new Dictionary<string, object?>()
        );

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
