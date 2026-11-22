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

namespace NoMercy.Api.Controllers.V1.Media;

// THE OTHER PAGES OF THE BROWSE GROUP. In the server each one is its own file, like GenresController.cs.
// They are together here only to keep the example short. Their slots are not part of this example.
// The addresses and icons are the ones the server has today (Services/LibraryNavigation.cs).

[Page("collection", Title = "Collections")]
[InNavigation(NavGroups.Browse, Icons.Collection, Order = 10)]
[ShowWhen<HasMovieLibrary>]
[Authorize(Policy = "MediaAccess")]
public class CollectionsController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("specials", Title = "Specials")]
[InNavigation(NavGroups.Browse, Icons.Sparkles, Order = 20)]
[ShowWhen<HasVideoLibrary>]
[Authorize(Policy = "MediaAccess")]
public class SpecialsController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("person", Title = "People")]
[InNavigation(NavGroups.Browse, Icons.User, Order = 40)]
[ShowWhen<HasVideoLibrary>]
[Authorize(Policy = "MediaAccess")]
public class PeopleController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("favorites", Title = "Favorites")]
[InNavigation(NavGroups.Browse, Icons.Heart, Order = 50)]
[ShowWhen<HasVideoLibrary>]
[Authorize(Policy = "MediaAccess")]
public class FavoritesController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("lists", Title = "My lists")]
[InNavigation(NavGroups.Browse, Icons.BulletList, Order = 60)]
[ShowWhen<HasVideoLibrary>]
[Authorize(Policy = "MediaAccess")]
public class ListsController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("anime/themes", Title = "Anime themes")]
[InNavigation(NavGroups.Browse, Icons.WitchHat, Order = 70)]
[ShowWhen<HasAnimeLibrary>]
[Authorize(Policy = "MediaAccess")]
public class AnimeThemesController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

[Page("anime/seasons", Title = "Anime seasons")]
[InNavigation(NavGroups.Browse, Icons.Collection, Order = 80)]
[ShowWhen<HasAnimeLibrary>]
[Authorize(Policy = "MediaAccess")]
public class AnimeSeasonsController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}

// The page of one library is its own file: LibraryController.cs.

// The page of one genre. A link to it is never typed:  PageLink.Of<GenreController>(genre.Id)  ->  /genres/18
[Page("genres/{id}")]
[Authorize(Policy = "MediaAccess")]
public class GenreController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index(int id) => Page();
}
