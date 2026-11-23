// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Rune;
using NoMercy.Rune.Engine;
using NoMercy.Data.Repositories;

namespace NoMercy.Api.Controllers.V1;

// THE PAGES THAT PLUGINS GIVE. The server serves them; the plugin builds them with the same Component builders.
//
//   GET /plugins/01K0000000000000000000RD01/stations            the whole page of the plugin
//   GET /plugins/01K0000000000000000000RD01/stations/Stations   one slot of it
//
// WHO IS THE PLUGIN? The first part of the address is the id the server holds for the install.
// It is not the name of the plugin, and the plugin does not send it. The server finds the plugin by that id
// in its own list, so one plugin cannot answer on the address of another.
// Every slot in the answer carries that id. The app shows the name from the server's plugin list.

[ApiController]
[Route("api/v{version:apiVersion}/plugins/{pluginId}/{route}")]
[Authorize(Policy = "MediaAccess")]
public class PluginPagesController(PluginPageRepository plugins, PageRenderer renderer) : ComponentController
{
    [HttpGet]
    public async Task<ActionResult<PageAnswer>> Page(string pluginId, string route) =>
        plugins.Find(pluginId, route) is { } page ? await renderer.PluginPage(page, pluginId, MountOf(pluginId), HttpContext) : Missing();

    [HttpGet("{slot}")]
    public async Task<ActionResult<PageSlot>> Slot(string pluginId, string route, string slot) =>
        plugins.Find(pluginId, route) is { } page && await renderer.PluginSlot(page, pluginId, MountOf(pluginId), slot, HttpContext) is { } answer
            ? answer
            : Missing();

    // Where this controller serves one plugin: /plugins/{its id}. From its own route, not typed.
    private static Uri MountOf(string pluginId) => ApiLink.To<PluginPagesController>(pluginId, string.Empty);

    // The one answer for a thing that does not exist: 404, the same as a page of the server.
    private NotFoundObjectResult Missing() => NotFound(NoMercy.Rune.Problem.Plain(StatusCodes.Status404NotFound, "Not found"));
}
