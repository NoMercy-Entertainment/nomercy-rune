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

// A FORM AND ITS WRITE. Two controllers, together here to read them as one story.
//
//   GET  /music/playlists/new      the page: one form with one field
//   POST /music/playlists { name } the write the form sends

[Page("music/playlists/new", Title = "New playlist")]
[Authorize(Policy = "MediaAccess")]
public class NewPlaylistController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page(Details);

    [Slot]
    [UpdateOn<Playlist>]
    public Form Details() =>
        Component.Form()
            .WithFields(Component.TextField("name").WithLabel("Name").Required().WithMaxLength(100))
            .WithSubmit(MediaActions.CreatePlaylist());
}

[ApiController]
[Route("api/v{version:apiVersion}/music/playlists")]
[Authorize(Policy = "MediaAccess")]
public class PlaylistsController(MusicService music) : ComponentController
{
    // The server checks the value. The form in the app is never the check.
    [HttpPost]
    public async Task<ActionResult<WriteAnswer>> Create(PlaylistRequest body)
    {
        if (string.IsNullOrWhiteSpace(body.Name))
            return Invalid("The playlist was not created", "name", "Give the playlist a name");

        await music.CreatePlaylist(body.Name);

        return await Changed<Playlist>("Playlist created");
    }
}

public sealed record PlaylistRequest(string? Name);
