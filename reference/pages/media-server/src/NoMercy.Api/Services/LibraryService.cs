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

// THE DATA OF THE LIBRARY. Data only.
// The repository raises TitleDeletedEvent when a title is gone: by a manager, a scan or a plugin.

public class LibraryService(ClientInfo client, LibraryRepository repository)
{
    // How many cards one part of a long list has. A TV shows fewer cards at once.
    private int CardsPerPart => client.Device.Screen is Screen.Tv or Screen.Cast ? 12 : 24;

    /// <summary>The titles of one library, one part at a time. "after" is the last title the client has.</summary>
    public Task<Paged<MediaTitle>> Titles(string libraryId, string? after) =>
        repository.TitlesOf(client.Account.Id, libraryId, after, CardsPerPart);

    public Task DeleteTitle(string type, string id) => repository.DeleteTitle(type, id);
}
