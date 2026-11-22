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

// THE DATA OF MUSIC: an album with its tracks, and the playlists of the user. Data only.

public class MusicService(ClientInfo client, MusicRepository repository)
{
    public Task<Album?> Album(string id) => repository.Album(client.Account.Id, id);

    public Task CreatePlaylist(string name) => repository.CreatePlaylist(client.Account.Id, name);
}
