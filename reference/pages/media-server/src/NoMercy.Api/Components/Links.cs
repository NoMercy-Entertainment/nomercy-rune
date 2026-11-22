// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Api.Controllers.V1;
using NoMercy.Api.Controllers.V1.Dashboard;
using NoMercy.Api.Controllers.V1.Media;
using NoMercy.Api.Controllers.V1.Music;
using NoMercy.Components;
using NoMercy.Rune;
using NoMercy.Database.Models;

namespace NoMercy.Api.Components;

// THE LINK TO A THING: a title, a library, a genre, an album, a plugin page.
// No address is typed here. Each link asks the page it leads to: PageLink.Of<GenreController>(genre.Id).
// The address itself is written once, on that page: [Page("genres/{id}")].

public static class Links
{
    public static Uri To(Library library) => PageLink.Of<LibraryController>(library.Id);

    /// <summary>The page of one title: the movie page or the show page.</summary>
    public static Uri To(MediaTitle title) =>
        title.Type == "movie" ? PageLink.Of<MovieController>(title.Id) : PageLink.Of<TvShowController>(title.Id);

    public static Uri To(Genre genre) => PageLink.Of<GenreController>(genre.Id);

    public static Uri To(Album album) => PageLink.Of<AlbumController>(album.Id);

    public static Uri To(Artist artist) => PageLink.Of<ArtistController>(artist.Id);

    public static Uri DashboardLibraries => PageLink.Of<LibrariesDashboardController>();

    /// <summary>A page that a plugin gives. The server serves it with PluginPagesController.</summary>
    public static Uri To(PluginPage page) => ApiLink.To<PluginPagesController>(page.PluginId, page.Route);
}

/// <summary>The icon of a library, by its type. A type without its own icon gets the folder.</summary>
public static class LibraryIcon
{
    public static string Of(Library library) =>
        library.Type switch
        {
            "anime" or "tv" => Icons.Monitor,
            "movie" => Icons.MovieClap,
            "music" => Icons.NoteDouble,
            _ => Icons.Folder,
        };
}
