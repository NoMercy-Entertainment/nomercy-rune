// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Api.Navigation;
using NoMercy.Components;
using NoMercy.Rune;

namespace NoMercy.Api.Controllers.V1.Music;

// THE PAGES OF THE MUSIC GROUP. In the server each one is its own file.
// They are together here only to keep the example short. Their slots are not part of this example.
// A user without a music library gets none of them.

[Page("music/start", Title = "Start")]
[InNavigation(NavGroups.Music, Icons.Folder, Order = 10)]
[ShowWhen<HasMusicLibrary>]
[Authorize(Policy = "MediaAccess")]
public class StartController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("music/artists", Title = "Artists")]
[InNavigation(NavGroups.Music, Icons.Speaker, Order = 20)]
[ShowWhen<HasMusicLibrary>]
[Authorize(Policy = "MediaAccess")]
public class ArtistsController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

// The page of one artist. A link to it is never typed:  PageLink.Of<ArtistController>(artist.Id)
[Page("music/artists/{id}")]
[Authorize(Policy = "MediaAccess")]
public class ArtistController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index(string id) => Page();
}

[Page("music/albums", Title = "Albums")]
[InNavigation(NavGroups.Music, Icons.Disk, Order = 30)]
[ShowWhen<HasMusicLibrary>]
[Authorize(Policy = "MediaAccess")]
public class AlbumsController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("music/tracks", Title = "Songs you like")]
[InNavigation(NavGroups.Music, Icons.Heart, Order = 40)]
[ShowWhen<HasMusicLibrary>]
[Authorize(Policy = "MediaAccess")]
public class TracksController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}
