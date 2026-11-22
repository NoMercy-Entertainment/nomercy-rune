// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Api.Services;
using NoMercy.Components;

namespace NoMercy.Api.Controllers.V1.Media;

// A MANAGER DELETES A SHOW. The controller does the write and gives its message. Nothing more.
// It does not tell the clients. The data does that: Components/DataChanges.cs.

[ApiController]
[Route("api/v{version:apiVersion}/titles")]
[Authorize(Policy = "Moderator")]
public class TitlesController(LibraryService library) : ComponentController
{
    [HttpDelete("{type}/{id}")]
    public async Task<WriteAnswer> Delete(string type, string id)
    {
        await library.DeleteTitle(type, id);

        return await Done("Title deleted");
    }
}
