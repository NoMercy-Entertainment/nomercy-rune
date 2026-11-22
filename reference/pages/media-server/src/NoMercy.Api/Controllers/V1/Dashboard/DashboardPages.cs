// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Components;

namespace NoMercy.Api.Controllers.V1.Dashboard;

// THE PAGES OF THE DASHBOARD. Only a manager may open them.
// Their slots are not part of this example. The page is here so that a link to it is never typed:
//   PageLink.Of<LibrariesDashboardController>()  ->  /dashboard/libraries

[Page("dashboard/libraries", Title = "Libraries")]
[Authorize(Policy = "Moderator")]
public class LibrariesDashboardController : PageController
{
    [HttpGet]
    public Task<PageAnswer> Index() => Page();
}
