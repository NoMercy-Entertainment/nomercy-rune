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

// THE PAGE OF ONE MOVIE. The same shape as TvShowController.cs: read that one first.
//   PageLink.Of<MovieController>(movie.Id)  ->  /movie/17473

[Page("movie/{id}")]
[Authorize(Policy = "MediaAccess")]
public class MovieController(TitleService titles) : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index(int id) => Page(Details, Similar);

    [Slot]
    [NotFoundWhenEmpty]
    [UpdateOn(When.PageLoad), UpdateOn<UserData>]
    public async Task<HomeCard?> Details(int id)
    {
        MediaTitle? movie = await titles.Movie(id);

        return Component.HomeCard(movie);
    }

    [Slot]
    [UpdateOn<Library>]
    public async Task<Carousel> Similar(int id)
    {
        IReadOnlyList<MediaTitle> movies = await titles.SimilarToMovie(id);

        return Component.Carousel().WithTitle("More like this").WithItems(movies.Select(Component.Card));
    }
}
