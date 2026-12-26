// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using NoMercy.Rune.Engine;

namespace NoMercy.Rune;

/// <summary>One thing the user can do: a button or a menu item. Build it with UiActions and change what differs.</summary>
public sealed record UiAction
{
    /// <summary>The id of the action, unique within its component.</summary>
    public required string Id { get; init; }

    /// <summary>The text on the button or menu item.</summary>
    public Text? Title { get; init; }

    /// <summary>The name of the icon the client draws.</summary>
    public string? Icon { get; init; }

    /// <summary>The address of a picture the client draws in place of the icon: the logo of a service.</summary>
    public string? Image { get; init; }

    /// <summary>The main button of its group.</summary>
    public bool? IsPrimary { get; init; }

    /// <summary>Drawn as a dangerous choice.</summary>
    public bool? IsDestructive { get; init; }

    /// <summary>What the client does when the user picks this action.</summary>
    public required ActionData Action { get; init; }

    /// <summary>Drawn, and read out, as not available now. The client does not run it.</summary>
    public bool? IsDisabled { get; init; }

    /// <summary>The key that runs it: "delete".</summary>
    public string? Key { get; init; }

    /// <summary>A toggle, and whether it is on: a like. A plain button has none.</summary>
    public bool? IsOn { get; init; }

    /// <summary>For a toggle: what runs when it is on. The client flips the toggle itself after an "ok".</summary>
    public ActionData? Undo { get; init; }

    /// <summary>A toggle: like.AsToggle(isLiked, unlike). This action runs when it is off, the other when it is on.</summary>
    public UiAction AsToggle(bool isOn, UiAction? whenOn = null) =>
        this with
        {
            IsOn = isOn,
            Undo = whenOn?.Action,
        };

    /// <summary>The title as a translation key, with optional values for its placeholders.</summary>
    public UiAction WithTitle([ConstantExpected] string key, object? values = null) =>
        this with
        {
            Title = new(key, values),
        };

    /// <summary>An icon by its name: WithIcon("trash")</summary>
    public UiAction WithIcon([ConstantExpected] string icon) => this with { Icon = icon };

    /// <summary>A picture by its address; null leaves the action without one.</summary>
    public UiAction WithImage(string? image) => this with { Image = image };

    /// <summary>Marks this as the main button of its group.</summary>
    public UiAction Primary() => this with { IsPrimary = true };

    /// <summary>Marks this as a dangerous choice.</summary>
    public UiAction Destructive() => this with { IsDestructive = true };

    /// <summary>Marks this as not available now.</summary>
    public UiAction Disabled() => this with { IsDisabled = true };

    /// <summary>The key that runs this action: WithKey("delete").</summary>
    public UiAction WithKey(string key) => this with { Key = key };

    /// <summary>The client asks the user first.</summary>
    public UiAction WithConfirm([ConstantExpected] string key, object? values = null) =>
        this with
        {
            Action = Action with { Confirm = new(key, values) },
        };

    /// <summary>The client opens this page when the write worked: a deleted thing has no page to stay on.</summary>
    public UiAction ThenOpen(Uri page) =>
        this with
        {
            Action = Action with { ThenOpen = page.OriginalString },
        };
}

/// <summary>The kinds of action of the engine. An app adds its own.</summary>
public static class UiActions
{
    /// <summary>The client opens this page.</summary>
    public static UiAction Navigate(string id, Uri page) =>
        new()
        {
            Id = id,
            Action = new() { Kind = "navigate", Target = page.OriginalString },
        };

    /// <summary>The client shares this address with its own share function. No call to the server.</summary>
    public static UiAction Share(string id, Uri url) =>
        new()
        {
            Id = id,
            Action = new() { Kind = "share", Target = url.OriginalString },
        };

    /// <summary>The client shows these items as a menu. Each item runs as its own action.</summary>
    public static UiAction Menu(string id, params UiAction[] items) =>
        new()
        {
            Id = id,
            Action = new()
            {
                Kind = "menu",
                Target = "",
                Items = items,
            },
        };

    /// <summary>The client gives these sources to the player of the app. With no player, the client hides it.</summary>
    public static UiAction Play(string id, params MediaSource[] sources) =>
        new()
        {
            Id = id,
            Action = new()
            {
                Kind = "play",
                Target = "",
                Sources = sources,
            },
        };

    /// <summary>
    /// Call one method of a controller. The verb and the address come from that method's own route label.
    ///   UiActions.Request&lt;UserDataController&gt;("like", nameof(UserDataController.Like), body, title.Type, title.Id)
    /// </summary>
    public static UiAction Request<TController>(
        string id,
        string method,
        object? body = null,
        params object[] ids
    )
        where TController : Microsoft.AspNetCore.Mvc.ControllerBase
    {
        ApiCall call = ApiLink.Call<TController>(method, ids);

        return Request(id: id, method: call.Verb, address: call.Address, body: body);
    }

    /// <summary>Call an address you got from a link: a plugin calls its own page.</summary>
    public static UiAction Request(
        string id,
        HttpMethod method,
        Uri address,
        object? body = null
    ) =>
        new()
        {
            Id = id,
            Action = new()
            {
                Kind = "request",
                Method = method.Method,
                Target = address.OriginalString,
                Body = body,
            },
        };

    /// <summary>A filter: ask one slot of a page again with a body. The client replaces that slot with the answer.</summary>
    /// <example>UiActions.Ask&lt;ProductsPage&gt;("kind", nameof(ProductsPage.Results))</example>
    public static UiAction Ask<TPage>(
        string id,
        string slot,
        object? body = null,
        params object[] ids
    )
        where TPage : PageController
    {
        string link = PageRenderer.LinkOf(
            PageLink.Of<TPage>(ids).OriginalString,
            typeof(TPage).GetMethod(slot)!
        );

        return new()
        {
            Id = id,
            Action = new()
            {
                Kind = "request",
                Method = "QUERY",
                Target = link,
                Body = body,
            },
        };
    }
}
