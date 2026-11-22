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

// THE GENRES PAGE. The four labels are everything the navigation needs:
//   [Page]          the address and the title        -> /genres, "Genres"
//   [InNavigation]  the group, the icon, the place
//   [ShowWhen]      only when the user has a video library
//   [Authorize]     only for a user who may open the page
// Nothing about this page is written anywhere else.

[Page("genres", Title = "Genres")]
[InNavigation(NavGroups.Browse, Icons.WitchHat, Order = 30)]
[ShowWhen<HasVideoLibrary>]
[Authorize(Policy = "MediaAccess")]
public class GenresController : PageController
{
    // The slots of this page are not part of this example.
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}
