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
using NoMercy.Components;
using NoMercy.Rune;

namespace Rune.DevServer.NavProbe;

[Page("probe/moderators", Title = "Moderators only")]
[InNavigation("probe", Icons.Info)]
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
    public async Task<IReadOnlyList<NavItem>> Entries()
    {
        IReadOnlyList<NavEntry> entries = await navigation.Group("probe");

        return [.. entries.Select(entry => Component.NavItem(entry.Title, entry.Icon, entry.Link))];
    }
}
