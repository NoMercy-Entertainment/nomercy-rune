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

// THIS FILE IS ALL YOU WRITE FOR THE HOME PAGE.
// Read it top to bottom: first the page, then each slot, then the pieces.
// In every slot: first the data (from the service), then the component (built here).

[Page("home", Title = "Home")]
[Authorize(Policy = "MediaAccess")]
public class HomeController(HomeService home) : PageController
{
    // ---- THE PAGE: what the client gets, top to bottom ----

    [HttpGet]
    public Task<PageAnswer> Index() =>
        Page(
            NothingToShow,
            Hero,
            ContinueWatching,
            LatestInLibraries,
            Genres
        );

    // ---- THE SLOTS: one method per place on the page ----
    // [Slot] gives the place its address.
// [UpdateOn] says when it is replaced, and names all the data it shows. One line, comma separated.

    // GET /home/NothingToShow
    // A message for a server with nothing to show yet. Else the slot is empty.
    // The first scan finds a title: the server says "Library changed", and the whole page fills. No timer.
    [Slot]
    [UpdateOn<Library>]
    public async Task<EmptyState?> NothingToShow()
    {
        HomeContent content = await home.Content();

        return content switch
        {
            HomeContent.NoLibraries => NoLibrariesYet(),
            HomeContent.Scanning => ScanningLibraries(),
            HomeContent.MusicOnly => MusicIsInMusic(),
            _ => null,
        };
    }

    // GET /home/Hero
    // Empty on a server with no titles. It fills when the first title comes in.
    [Slot]
    [UpdateOn(When.PageLoad), UpdateOn<Library>]
    public async Task<HomeCard?> Hero()
    {
        MediaTitle? title = await home.RandomTitle();

        return Component.HomeCard(title);
    }

    // GET /home/continue
    // Empty for a new user. The slot is there all the same, and fills when the user watches something.
    [Slot("continue")]
    [UpdateOn(When.PageLoad), UpdateOn<UserData>]
    public async Task<Carousel> ContinueWatching()
    {
        IReadOnlyList<MediaTitle> titles = await home.ContinueWatching();

        return Component.Carousel()
            .WithTitle("Continue watching")
            .WithItems(titles.Select(ContinueCard));
    }

    // GET /libraries/latest
    [Slot("/libraries/latest")]
    [ShowFor(Screen.Desktop)]
    [UpdateOn<Library>]
    public async Task<IEnumerable<Carousel>> LatestInLibraries()
    {
        IReadOnlyList<Library> libraries = await home.LibrariesWithLatest();

        return libraries.Select(LibraryRow);
    }

    // GET /home/Genres
    [Slot]
    [UpdateOn<Library>]
    public async Task<IEnumerable<Carousel>> Genres()
    {
        IReadOnlyList<Genre> genres = await home.GenresWithTitles();

        return genres.Select(GenreRow);
    }

    // ---- THE PIECES: how one row and one card of this page look ----

    // Only a manager gets the button. Another user is told whom to ask.
    private EmptyState NoLibrariesYet()
    {
        EmptyState message = Component.EmptyState()
            .WithIcon(Icons.Library)
            .WithTitle("No libraries yet");

        return ClientInfo.Account.Can(Permission.Moderator)
            ? message.WithDescription("Create your first library to get started.").WithActions(MediaActions.AddLibrary())
            : message.WithDescription("Ask the server owner to add a library.");
    }

    private static EmptyState ScanningLibraries() =>
        Component.EmptyState()
            .WithIcon(Icons.Scanning)
            .WithTitle("Scanning your libraries")
            .WithDescription("Content will appear as it's found. This usually takes a few minutes.");

    private static EmptyState MusicIsInMusic() =>
        Component.EmptyState()
            .WithIcon(Icons.Library)
            .WithTitle("Your music is in Music")
            .WithDescription("This server has music libraries only. Open Music to start listening.")
            .WithActions(MediaActions.OpenMusic());

    private static Card ContinueCard(MediaTitle title) =>
        Component.Card(title)
            .WithWatch()
            .AddToMenu(MediaActions.RemoveFromContinueWatching(title));

    private static Carousel LibraryRow(Library library) =>
        Component.Carousel()
            .WithTitle("Latest in {library}", new { library = library.Title })
            .WithMoreLink(Links.To(library))
            .WithItems(library.Latest.Select(Component.Card));

    private static Carousel GenreRow(Genre genre) =>
        Component.Carousel()
            .WithTitle(Words.Verbatim(genre.Name))
            .WithMoreLink(Links.To(genre))
            .WithItems(genre.Titles.Select(Component.Card));
}
