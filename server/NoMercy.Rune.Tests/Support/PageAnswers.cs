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

namespace NoMercy.Rune.Tests.Support;

/// <summary>The whole answer of a page, without a web server.</summary>
internal static class PageAnswers
{
    private static readonly ClientInfo Client = new(
        new("", new HashSet<string>()),
        new(Screen.Desktop, Input.Pointer, new HashSet<string>()),
        "en",
        "US"
    );

    public static Task<PageAnswer> Of(PageController page)
    {
        page.ControllerContext = new()
        {
            HttpContext = new DefaultHttpContext
            {
                RequestServices = new ServiceCollection().BuildServiceProvider(),
            },
            RouteData = new(),
        };

        return new PageRenderer(Client).WholePage(page, new Dictionary<string, object?>());
    }
}
