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

// THE SEARCH PAGE: one slot, three things it can show.
//
//   GET   /search                      no text yet: a message
//   QUERY /search  { "query": "game" } hits: a grid of cards
//   QUERY /search  { "query": "zzz" }  no hits: a message with the text the user typed
//
// QUERY is the HTTP verb for a read that carries a body (RFC 10008). The text is not in the address.
// The slot answers with the body it was asked with. The app asks it again the same way,
// and keeps the results of each text apart.

[Page("search", Title = "Search")]
[Authorize(Policy = "MediaAccess")]
public class SearchController(TitleService titles) : PageController
{
    [HttpGet, HttpQuery]
    public Task<PageAnswer> Index([FromBody] SearchRequest? search = null) => Page(Results);

    [Slot]
    [UpdateOn<Library>]
    public async Task<IComponent> Results([FromBody] SearchRequest? search = null)
    {
        if (string.IsNullOrWhiteSpace(search?.Query))
            return NoTextYet();

        IReadOnlyList<MediaTitle> hits = await titles.Search(search.Query);

        return Component
            .Grid()
            .WithItems(hits.Select(Component.Card))
            .WhenEmpty(NothingFound(search.Query));
    }

    // ---- THE PIECES ----

    private static EmptyState NoTextYet() =>
        Component.EmptyState()
            .WithTitle("Search for a movie or a show")
            .WithDescription("Type a title to start.");

    private static EmptyState NothingFound(string query) =>
        Component.EmptyState()
            .WithTitle("Nothing found for {query}", new { query })
            .WithDescription("Try another title.");
}

/// <summary>What the app sends to search.</summary>
public sealed record SearchRequest(string? Query);
