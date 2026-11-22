// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Api.Components;
using NoMercy.Api.Services;
using NoMercy.Components;
using NoMercy.Rune;
using NoMercy.Database.Models;

namespace NoMercy.Api.Controllers.V1.Media;

// THE PAGE OF ONE LIBRARY: every title in it, as a grid. A long list, so it comes in parts.
//
//   GET /libraries/01HMOVIES                     the whole page, with the first cards
//   GET /libraries/01HMOVIES/Titles?after=9124   the next cards
//
// It is not in the navigation by a label: there is one entry per library, so the setup makes them from data.
//   PageLink.Of<LibraryController>(library.Id)  ->  /libraries/01HMOVIES

[Page("libraries/{id}")]
[Authorize(Policy = "MediaAccess")]
public class LibraryController(LibraryService libraries) : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index(string id, string? after = null) => Page(Titles);

    [Slot]
    [UpdateOn<Library>]
    public async Task<Grid> Titles(string id, string? after = null)
    {
        Paged<MediaTitle> titles = await libraries.Titles(id, after);

        return Component.Grid()
            .WithItems(titles.Items.Select(Component.Card))
            .WithMoreAfter(titles.After)
            .WhenEmpty(NothingHereYet());
    }

    private static EmptyState NothingHereYet() =>
        Component.EmptyState()
            .WithIcon(Icons.Library)
            .WithTitle("Nothing in this library yet")
            .WithDescription("Titles appear here when a scan finds them.");
}
