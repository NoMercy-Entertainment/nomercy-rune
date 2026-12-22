// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace NoMercy.Rune;

// THE NAVIGATION COMES FROM THE PAGES THEMSELVES.
//
// A page says once, on its own controller, that it is in the navigation:
//
//   [Page("departments", Title = "Departments")] [InNavigation(NavGroups.Browse, "grid", Order = 30)]
//   [ShowWhen<HasProducts>] [Authorize(Policy = "Customer")]
//   public class DepartmentsController : PageController
//
// From that the library makes the entry: the title, the icon, the link.
// Nobody types a link. A user gets the entry only when that user may open the page:
//   - [Authorize]    the user has the permission of the page
//   - [ShowFor]      the screen fits
//   - [ShowWhen]     the page has something to show for this user

/// <summary>The link of a page, read from its own [Page] route.</summary>
public static class PageLink
{
    /// <summary>PageLink.Of&lt;DepartmentsController&gt;()  ->  /departments</summary>
    public static Uri Of<TPage>(params object[] ids)
        where TPage : PageController => Of(typeof(TPage), ids);

    /// <summary>PageLink.Of&lt;LibraryController&gt;(library.Id)  ->  /shelves/01HFICTION</summary>
    public static Uri Of(Type page, params object[] ids)
    {
        string route = page.GetCustomAttribute<PageAttribute>()!.Route;
        string[] parts = route.Split('/');

        // Each {part} of the route takes the next id.
        int next = 0;
        for (int index = 0; index < parts.Length; index++)
            if (parts[index].StartsWith('{'))
                parts[index] = ids[next++].ToString()!;

        return new("/" + string.Join('/', parts), UriKind.Relative);
    }

    /// <summary>The link of the page that is open now: each {part} takes its value from the request.</summary>
    internal static Uri Of(Type page, IDictionary<string, object?> requestValues)
    {
        string route = page.GetCustomAttribute<PageAttribute>()!.Route;
        string[] parts = route.Split('/');

        for (int index = 0; index < parts.Length; index++)
            if (parts[index].StartsWith('{'))
                parts[index] = requestValues[NameOf(parts[index])]!.ToString()!;

        return new("/" + string.Join('/', parts), UriKind.Relative);
    }

    // "{kind:regex(^(alpha|beta)$)}" -> "kind": the route value has the name without its constraint.
    private static string NameOf(string part) => part.Trim('{', '}').Split(':')[0];
}

/// <summary>One entry of the navigation, as data. The app makes its own component from it.</summary>
public sealed record NavEntry(Text Title, string Icon, Uri Link);

/// <summary>Builds the navigation entries of one group, for the user who asks.</summary>
public sealed class PageNavigation(
    IActionDescriptorCollectionProvider actions,
    IAuthorizationService authorization,
    IAuthorizationPolicyProvider policies,
    IHttpContextAccessor http,
    ClientInfo client,
    IServiceProvider services
)
{
    /// <summary>The entries of one group, in their order. Only the pages this user may open.</summary>
    public async Task<IReadOnlyList<NavEntry>> Group(string group)
    {
        List<NavEntry> entries = [];

        foreach (Type page in PagesIn(group))
        {
            if (await MayOpen(page))
                entries.Add(EntryOf(page));
        }

        return entries;
    }

    // Every controller with [Page] and [InNavigation] of this group.
    private IEnumerable<Type> PagesIn(string group) =>
        actions
            .ActionDescriptors.Items.OfType<ControllerActionDescriptor>()
            .Select(action => action.ControllerTypeInfo.AsType())
            .Distinct()
            .Where(page => page.GetCustomAttribute<InNavigationAttribute>()?.Group == group)
            .OrderBy(page => page.GetCustomAttribute<InNavigationAttribute>()!.Order);

    private async Task<bool> MayOpen(Type page)
    {
        if (!page.GetCustomAttributes<ShowForAttribute>().All(showFor => showFor.Fits(client)))
            return false;

        foreach (IShowWhen showWhen in page.GetCustomAttributes().OfType<IShowWhen>())
        {
            IPageCondition condition = (IPageCondition)
                ActivatorUtilities.CreateInstance(services, showWhen.Condition);
            if (!await condition.Holds())
                return false;
        }

        // The same check ASP.NET does when the user opens the page.
        AuthorizationPolicy? policy = await AuthorizationPolicy.CombineAsync(
            policies,
            page.GetCustomAttributes<AuthorizeAttribute>()
        );
        if (policy is null)
            return true;

        AuthorizationResult allowed = await authorization.AuthorizeAsync(
            http.HttpContext!.User,
            policy
        );
        return allowed.Succeeded;
    }

    private static NavEntry EntryOf(Type page)
    {
        PageAttribute definition = page.GetCustomAttribute<PageAttribute>()!;
        InNavigationAttribute entry = page.GetCustomAttribute<InNavigationAttribute>()!;

        return new(new Text(definition.Title ?? definition.Route), entry.Icon, PageLink.Of(page));
    }
}
