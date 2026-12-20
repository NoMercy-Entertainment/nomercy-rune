// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;

namespace NoMercy.Rune;

// NOBODY TYPES AN ADDRESS. An address is written once: in the route label of the place it leads to.
// Everything else asks that place for its address.
//
//   a page                PageLink.Of<LibraryController>(library.Id)            ->  /shelves/01HFICTION
//   a controller          ApiLink.To<PluginPagesController>(pluginId, route)    ->  /plugins/01K0000000000000000000RD01/stations
//   one method of it      ApiLink.Call<UserDataController>(nameof(UserDataController.RemoveContinue))
//                                                                               ->  DELETE /userData/continue
//
// A method also knows its verb ([HttpDelete]). So a button never types a verb or an address:
//   UiActions.Request<UserDataController>("remove", nameof(UserDataController.RemoveContinue), body)
//
// Change a route, and every link and every button follows. Rename a method, and the compiler says so.

/// <summary>A call to one method of a controller: its verb and its address.</summary>
public sealed record ApiCall(HttpMethod Verb, Uri Address);

/// <summary>Finds the address and the verb of a controller method, so no one types them.</summary>
public static class ApiLink
{
    /// <summary>The address of a controller, from its [Route]. Each {part} takes the next id.</summary>
    public static Uri To<TController>(params object[] ids)
        where TController : ControllerBase =>
        new(Fill(RouteOf(typeof(TController)), ids), UriKind.Relative);

    /// <summary>The verb and the address of one method, from its [HttpPost], [HttpDelete] and so on.</summary>
    public static ApiCall Call<TController>(string method, params object[] ids)
        where TController : ControllerBase
    {
        HttpMethodAttribute label = typeof(TController)
            .GetMethod(method)!
            .GetCustomAttributes<HttpMethodAttribute>()
            .First();

        // "/api/..." on a method is a full route. Anything else comes after the route of the controller.
        string route = label.Template switch
        {
            null or "" => RouteOf(typeof(TController)),
            { } full when full.StartsWith('/') => full,
            { } part => $"{RouteOf(typeof(TController))}/{part}",
        };

        return new(new(label.HttpMethods.First()), new(Fill(route, ids), UriKind.Relative));
    }

    private static string RouteOf(Type controller) =>
        controller.GetCustomAttribute<RouteAttribute>()!.Template;

    // "api/v{version:apiVersion}/userData/continue" -> "/userData/continue". Each {part} takes the next id.
    internal static string Fill(string route, object[] ids)
    {
        IEnumerable<string> parts = route
            .Split('/', StringSplitOptions.RemoveEmptyEntries)
            .SkipWhile(part => part is "api" || part.StartsWith("v{"));

        int next = 0;
        return "/"
            + string.Join(
                '/',
                parts.Select(part =>
                    part.StartsWith('{') switch
                    {
                        true => ids[next++].ToString(),
                        false => part,
                    }
                )
            );
    }
}
