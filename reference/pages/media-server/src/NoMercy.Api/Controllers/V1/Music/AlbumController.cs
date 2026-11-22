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

namespace NoMercy.Api.Controllers.V1.Music;

// THE PAGE OF ONE ALBUM: its songs, under each other.
//
//   GET /music/albums/album-1          the whole page
//   GET /music/albums/album-1/Tracks   the list of songs
//
// A click on a song says: play this album, start at this song.
//   { kind: "play", target: "album/album-1", body: { startAt: "track/track-2" } }
// The same as today: the list to play, and the item to start from.

[Page("music/albums/{id}")]
[Authorize(Policy = "MediaAccess")]
public class AlbumController(MusicService music) : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index(string id) => Page(Tracks);

    // The page is about this album. No album with this id: 404 Not Found.
    [Slot]
    [NotFoundWhenEmpty]
    [UpdateOn<Library>, UpdateOn<UserData>]
    public async Task<List?> Tracks(string id)
    {
        Album? album = await music.Album(id);
        if (album is null)
            return null;

        return Component.List().WithItems(album.Tracks.Select(track => Component.TrackRow(track, album)));
    }
}
