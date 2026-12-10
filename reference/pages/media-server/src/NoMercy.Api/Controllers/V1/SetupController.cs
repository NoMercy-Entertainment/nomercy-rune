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
using NoMercy.Api.Navigation;
using NoMercy.Api.Services;
using NoMercy.Components;
using NoMercy.Rune;
using NoMercy.Database.Models;

namespace NoMercy.Api.Controllers.V1;

// APP SETUP: what the media server puts in the frame of the app.
// This is the controller the server has today (api/v1/setup). The app calls it as a setup step.
// The frame itself (a bottom bar, a sidebar, a row on a TV) is the client's.
//
// Setup is a page like any other: slots, each with an address. A slot is a place in the frame.
// The account, the server list and the settings are not here. The SaaS gives those.
//
// NO PAGE IS LISTED HERE. A page puts itself in the navigation, on its own controller:
//   [Page("genres", Title = "Genres")]
//   [InNavigation(NavGroups.Browse, Icons.WitchHat, Order = 30)]
// A new page with that label shows up here by itself, for every user who may open it.

[Page("setup")]
[Authorize]
public class SetupController(SetupService setup, PageNavigation navigation) : PageController
{
    // ---- THE NAVIGATION: its places, in the order they are drawn ----

    [HttpGet("navigation")]
    public Task<PageAnswer> Navigation() => Page(Libraries, Browse, Plugins, Music);

    // ---- THE TEXTS: every text of the server, in the language of the app ----
    // A component sends a text as a key and raw values:  { key: "Latest in {library}", values: { library: "Anime" } }
    // The app asks this table once, finds the key, and fills in the values in its own number and date style.
    // English has an empty table: the key is the English text.

    [HttpGet("translations")]
    public new Translations Translations() => new() { Language = ClientInfo.Language, Texts = setup.Texts() };

    // ---- THE SLOTS ----

    // GET /setup/navigation/libraries
    // From data: one entry per video library this user may see.
    [Slot("navigation/libraries")]
    [UpdateOn<Library>]
    public async Task<IEnumerable<NavItem>> Libraries()
    {
        IReadOnlyList<Library> libraries = await setup.VideoLibraries();

        return libraries.Select(LibraryEntry);
    }

    // GET /setup/navigation/browse
    // From the pages: every page in the Browse group that this user may open.
    [Slot("navigation/browse")]
    [UpdateOn<Library>]
    public async Task<IReadOnlyList<NavItem>> Browse()
    {
        IReadOnlyList<NavEntry> entries = await navigation.Group(NavGroups.Browse);

        return [.. entries.Select(entry => Component.NavItem(entry.Title, entry.Icon, entry.Link))];
    }

    // GET /setup/navigation/plugins
    // From data: the pages the plugins add. Empty when there are none. The place is there all the same.
    [Slot("navigation/plugins")]
    [UpdateOn<Plugin>]
    public async Task<IEnumerable<NavItem>> Plugins()
    {
        IReadOnlyList<PluginPage> pages = await setup.PluginPages();

        return pages.Select(PluginEntry);
    }

    // GET /setup/navigation/music
    // From the pages: every page in the Music group that this user may open.
    [Slot("navigation/music")]
    [UpdateOn<Library>]
    public async Task<IReadOnlyList<NavItem>> Music()
    {
        IReadOnlyList<NavEntry> entries = await navigation.Group(NavGroups.Music);

        return [.. entries.Select(entry => Component.NavItem(entry.Title, entry.Icon, entry.Link))];
    }

    // ---- THE PIECES ----

    private static NavItem LibraryEntry(Library library) =>
        Component.NavItem(Words.Verbatim(library.Title), LibraryIcon.Of(library), Links.To(library));

    private static NavItem PluginEntry(PluginPage page) =>
        Component.NavItem(Words.Verbatim(page.Title), Icons.Plugin, Links.To(page));
}
