// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Components;
using NoMercy.Data.Repositories;
using NoMercy.Database.Models;

namespace NoMercy.Api.Services;

// THE DATA OF THE HOME PAGE. Data only: this file knows no component.
// ClientInfo is injected: the service knows who asks. No method takes it as an argument.
// The repository stays plain: it gets a user id, a language, a country. A job can call it too.

public enum HomeContent
{
    /// <summary>There are titles to show.</summary>
    Ready,

    /// <summary>The server has no library.</summary>
    NoLibraries,

    /// <summary>There are libraries, and no title is found yet.</summary>
    Scanning,

    /// <summary>Every library is a music library. The home page shows video.</summary>
    MusicOnly,
}

public class HomeService(ClientInfo client, HomeRepository repository)
{
    /// <summary>Is there anything to show on the home page? If not: why not.</summary>
    public async Task<HomeContent> Content()
    {
        LibraryCounts counts = await repository.LibraryCounts(client.Account.Id, client.Country);

        if (counts.Libraries == 0)
            return HomeContent.NoLibraries;

        if (counts.MusicLibraries == counts.Libraries)
            return HomeContent.MusicOnly;

        return counts.Titles == 0 ? HomeContent.Scanning : HomeContent.Ready;
    }

    public Task<MediaTitle?> RandomTitle() =>
        repository.RandomTitle(client.Account.Id, client.Language, client.Country);

    public Task<IReadOnlyList<MediaTitle>> ContinueWatching() =>
        repository.ContinueWatching(client.Account.Id, client.Language, client.Country);

    // A row on the home page is cut here, by the screen. The rest is on the "See all" page of the row,
    // which pages by itself. So the home page stays small and no row needs its own "next" address.
    private int CardsPerRow => client.Device.Screen is Screen.Tv or Screen.Cast ? 6 : 10;

    public Task<IReadOnlyList<Library>> LibrariesWithLatest() =>
        repository.LibrariesWithLatest(client.Account.Id, client.Language, client.Country, CardsPerRow);

    public Task<IReadOnlyList<Genre>> GenresWithTitles() =>
        repository.GenresWithTitles(client.Account.Id, client.Language, client.Country, CardsPerRow);

    public Task RemoveContinue(string type, string id) =>
        repository.RemoveContinue(client.Account.Id, type, id);
}
