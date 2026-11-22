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

// THE PAGE OF ONE SHOW: a page with an id in its address.
//
//   GET /tv/37136            the whole page
//   GET /tv/37136/Details    one slot
//   GET /tv/37136/Similar    one slot
//
// The id is written once, in [Page]. A slot that needs it takes it as an argument with the same name.
// A link to this page is never typed:  PageLink.Of<TvShowController>(show.Id)  ->  /tv/37136

[Page("tv/{id}")]
[Authorize(Policy = "MediaAccess")]
public class TvShowController(TitleService titles) : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index(int id) => Page(Details, Seasons, Similar);

    // The page is about this show. No show with this id: 404 Not Found.
    [Slot]
    [NotFoundWhenEmpty]
    [UpdateOn(When.PageLoad), UpdateOn<UserData>]
    public async Task<HomeCard?> Details(int id)
    {
        MediaTitle? show = await titles.TvShow(id);

        return Component.HomeCard(show);
    }

    // One row per season. A new episode comes in (Library) or the user watches one (UserData): the rows load again.
    [Slot]
    [UpdateOn<Library>, UpdateOn<UserData>]
    public async Task<IEnumerable<Carousel>> Seasons(int id)
    {
        IReadOnlyList<Season> seasons = await titles.Seasons(id);

        return seasons.Select(SeasonRow);
    }

    [Slot]
    [UpdateOn<Library>]
    public async Task<Carousel> Similar(int id)
    {
        IReadOnlyList<MediaTitle> shows = await titles.SimilarToTvShow(id);

        return Component.Carousel().WithTitle("More like this").WithItems(shows.Select(Component.Card));
    }

    // ---- THE PIECES ----

    private static Carousel SeasonRow(Season season) =>
        Component.Carousel()
            .WithId($"season/{season.Number}")
            .WithTitle("Season {number}", new { number = season.Number })
            .WithItems(season.Episodes.Select(Component.Card));
}
