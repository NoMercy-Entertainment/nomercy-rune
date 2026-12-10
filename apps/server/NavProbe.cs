// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Harness only, not part of the example.
// Proves the [Authorize] check of the navigation: a page only a moderator may open.

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Rune;
using Rune.Tests;

namespace Rune.DevServer.NavProbe;

[Page("probe/moderators", Title = "Moderators only")]
[InNavigation("probe", "info")]
[Authorize(Policy = "Moderator")]
public class ModeratorsOnlyController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("probe")]
[Authorize]
public class ProbeController(PageNavigation navigation) : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page(Entries);

    [Slot]
    public async Task<IReadOnlyList<TestTile>> Entries()
    {
        IReadOnlyList<NavEntry> entries = await navigation.Group("probe");

        return [.. entries.Select(entry => new TestTile(entry.Link.OriginalString, entry.Title))];
    }
}
