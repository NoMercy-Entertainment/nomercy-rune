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
using NoMercy.Rune;
using NoMercy.Database.Models;

namespace NoMercy.Api.Controllers.V1.Media;

// A WRITE. This controller is not a page, so it is a ComponentController.
// The address and the body stay what they are today: DELETE /userData/continue  { id, type }

[ApiController]
[Route("api/v{version:apiVersion}/userData")]
[Authorize(Policy = "MediaAccess")]
public class UserDataController(HomeService home, TitleService titles) : ComponentController
{
    // POST /movie/17473/like  { value }     the address the server has today
    // One thing changed. Every slot that shows this title loads again: its card gets the heart
    // and the menu gets the way back. No other slot is touched.
    [HttpPost("/api/v{version:apiVersion}/{type}/{id:int}/like")]
    public async Task<WriteAnswer> Like(string type, int id, LikeRequest body)
    {
        await titles.Like(type, id, body.Value);

        return body.Value
            ? await Updated("Added to favorites", MediaName.Of(type, id.ToString()))
            : await Updated("Removed from favorites", MediaName.Of(type, id.ToString()));
    }

    // POST /movie/17473/watch-list  { add }     the address the server has today
    [HttpPost("/api/v{version:apiVersion}/{type}/{id:int}/watch-list")]
    public async Task<WriteAnswer> WatchList(string type, int id, WatchListRequest body)
    {
        await titles.WatchList(type, id, body.Add);

        return body.Add
            ? await Updated("Added to watch list", MediaName.Of(type, id.ToString()))
            : await Updated("Removed from watch list", MediaName.Of(type, id.ToString()));
    }

    [HttpDelete("continue")]
    public async Task<WriteAnswer> RemoveContinue(FavoriteRequest body)
    {
        await home.RemoveContinue(body.Type, body.Id);

        // The client takes this one card out of every slot with [UpdateOn<UserData>].
        // The title stays in the other rows: those show Library data.
        return await Removed<UserData>("Item removed", MediaName.Of(body.Type, body.Id));
    }
}

public sealed record FavoriteRequest(string Id, string Type);

public sealed record LikeRequest(bool Value);

public sealed record WatchListRequest(bool Add);
