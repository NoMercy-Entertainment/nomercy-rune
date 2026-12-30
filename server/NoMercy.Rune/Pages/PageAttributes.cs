// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;

namespace NoMercy.Rune;

// The words you put above a controller and its methods.

/// <summary>The controller is a page. The route is also the key of the page.</summary>
[AttributeUsage(AttributeTargets.Class)]
public sealed class PageAttribute(string route)
    : RouteAttribute("api/v{version:apiVersion}/" + route)
{
    /// <summary>The route as you wrote it: "home".</summary>
    public string Route => route;

    /// <summary>The page title. The English text is the translation key.</summary>
    public string? Title { get; init; }
}

/// <summary>Words of another state or screen, on a slot or a component class: [Words("No books yet")]</summary>
[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class, AllowMultiple = true)]
public sealed class WordsAttribute(params string[] keys) : Attribute
{
    /// <summary>The translation keys this slot or component can send.</summary>
    public IReadOnlyList<string> Keys => keys;
}

/// <summary>
/// The page is in the navigation. The library makes the entry from the page itself:
/// the title and the link from [Page], the icon and the place from here.
///   [InNavigation(NavGroups.Browse, "witchHat", Order = 30)]
/// </summary>
[AttributeUsage(AttributeTargets.Class)]
public sealed class InNavigationAttribute(string group, string icon) : Attribute
{
    /// <summary>The part of the navigation: the app names its groups in one list.</summary>
    public string Group => group;

    /// <summary>The name of the icon of the entry.</summary>
    public string Icon => icon;

    /// <summary>The place inside the group. Low numbers first.</summary>
    public int Order { get; init; }
}

/// <summary>
/// The page is only offered when it has something to show for this user.
///   [ShowWhen&lt;HasProducts&gt;]
/// The condition is a small class of the app. It gets its services injected.
/// </summary>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = true)]
public sealed class ShowWhenAttribute<TCondition> : Attribute, IShowWhen
    where TCondition : IPageCondition
{
    /// <summary>The class that decides whether the page is offered.</summary>
    public Type Condition => typeof(TCondition);
}

/// <summary>A label that names the condition class of a page.</summary>
public interface IShowWhen
{
    /// <summary>The class that decides whether the page is offered.</summary>
    Type Condition { get; }
}

/// <summary>A condition that decides whether a page has something to show for this user.</summary>
public interface IPageCondition
{
    /// <summary>True when the page has something to show.</summary>
    Task<bool> Holds();
}

/// <summary>
/// The method fills one slot of the page: a place with its own address.
/// The slot is always in the page, also when it has nothing to show. Then the client draws nothing for it.
/// The order on the screen is the order in Page(...), in the Index method. Without an Index method it is
/// the order of the slots in the file, a base class before its page; Order moves a slot from there.
///
/// The address, three ways:
///   [Slot]                         the page route plus the method name: /products/Recent
///   [Slot("recent")]               the page route plus your own part:   /products/recent
///   [Slot("/products/featured")]  your own full address:                /products/featured
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class SlotAttribute(string? address = null) : Attribute
{
    /// <summary>The own part or the own full address of the slot, or null for the method name.</summary>
    public string? Address => address;

    /// <summary>The place on the page. Low numbers first; slots with the same number keep the file's order.</summary>
    public int Order { get; init; }
}

/// <summary>
/// The slot holds the thing the page is about, such as a product on its detail page.
/// When the slot has nothing to show, the thing does not exist: the answer is 404 Not Found.
/// The slots after it do not run.
/// </summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class NotFoundWhenEmptyAttribute : Attribute;

/// <summary>
/// Who gets the slot. Without it: everyone.
///   [ShowFor(Screen.Desktop)]          only these screens
///   [ShowFor("moderator")]             only accounts with this permission (the app's own name)
/// For anyone else the method does not run. Two labels on one slot: both must fit.
/// </summary>
[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class, AllowMultiple = true)]
public sealed class ShowForAttribute : Attribute
{
    /// <summary>Only these screens get the slot.</summary>
    /// <param name="screens">The screens that get the slot.</param>
    public ShowForAttribute(params Screen[] screens) => Screens = screens;

    /// <summary>Only accounts with one of these permissions get the slot.</summary>
    /// <param name="permissions">The permission names of the app.</param>
    public ShowForAttribute(params string[] permissions) => Permissions = permissions;

    /// <summary>The screens that get the slot. Empty means every screen.</summary>
    public IReadOnlyList<Screen> Screens { get; } = [];

    /// <summary>The permissions that get the slot. Empty means every account.</summary>
    public IReadOnlyList<string> Permissions { get; } = [];

    /// <summary>True when this client may get the slot.</summary>
    public bool Fits(ClientInfo client) =>
        (Screens.Count == 0 || Screens.Contains(client.Device.Screen))
        && (Permissions.Count == 0 || Permissions.Any(client.Account.Can));
}

/// <summary>Only for a route with this value: [Page("pages/{kind}/{id}")] + [When("product")] runs on /pages/product/2.</summary>
[AttributeUsage(AttributeTargets.Method)]
public sealed class WhenAttribute(params string[] values) : Attribute
{
    /// <summary>The route values the slot runs for.</summary>
    public IReadOnlyList<string> Values => values;

    /// <summary>True when one value of the route is one of these.</summary>
    public bool Fits(IDictionary<string, object?> route) =>
        route.Values.OfType<string>().Any(value => values.Contains(value, StringComparer.Ordinal));
}

/// <summary>When a slot is replaced with a fresh one on its own.</summary>
public enum When
{
    /// <summary>Each time the user comes to the page, also when coming back to it.</summary>
    PageLoad,

    /// <summary>On a timer, while the page is open.</summary>
    Interval,
}

/// <summary>
/// When this happens, the slot is replaced with a fresh one.
///   [UpdateOn(When.PageLoad)]        the user comes to the page
///   [UpdateOn(When.Interval, 5000)]  every 5 seconds
/// A slot can have more than one.
/// </summary>
[AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
public sealed class UpdateOnAttribute(When when, int intervalMs = 0) : Attribute, IUpdateRule
{
    /// <summary>The update rule the client reads.</summary>
    public UpdateRule Rule =>
        when switch
        {
            When.Interval => new() { When = "interval", IntervalMs = intervalMs },
            _ => new() { When = "pageLoad" },
        };
}

/// <summary>
/// When this data changes, the slot is replaced with a fresh one.
///   [UpdateOn&lt;UserData&gt;]
/// A write says which data it changed: return await Changed&lt;UserData&gt;("Item removed");
/// The data class is the name. Nothing is typed twice.
/// </summary>
[AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
public sealed class UpdateOnAttribute<TData> : Attribute, IUpdateRule
{
    /// <summary>The update rule the client reads.</summary>
    public UpdateRule Rule => new() { When = "changed", Data = typeof(TData).Name };
}

/// <summary>An attribute that gives a slot one update rule.</summary>
public interface IUpdateRule
{
    /// <summary>The update rule the client reads.</summary>
    UpdateRule Rule { get; }
}

/// <summary>
/// The QUERY verb (RFC 10008): a read that carries a body. For search and filters.
/// ASP.NET has no attribute for it yet. This one stands on the framework's own base class.
/// </summary>
public sealed class HttpQueryAttribute(string template = "")
    : HttpMethodAttribute([Microsoft.AspNetCore.Http.HttpMethods.Query], template);
