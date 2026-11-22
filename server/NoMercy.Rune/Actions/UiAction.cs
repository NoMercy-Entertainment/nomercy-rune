// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;

namespace NoMercy.Components;

// One thing the user can do: a button on a component, or an item in its menu.
// It is a title, an icon and an action. You build it with UiActions (below) and change what differs.

public sealed record UiAction
{
    public required string Id { get; init; }

    public Text? Title { get; init; }

    public string? Icon { get; init; }

    /// <summary>The main button of its group.</summary>
    public bool? IsPrimary { get; init; }

    /// <summary>Drawn as a dangerous choice.</summary>
    public bool? IsDestructive { get; init; }

    public required NmAction Action { get; init; }

    public UiAction WithTitle([ConstantExpected] string key, object? values = null) =>
        this with { Title = new(key, values) };

    /// <summary>An icon from the list: WithIcon(Icons.Trash)</summary>
    public UiAction WithIcon([ConstantExpected] string icon) => this with { Icon = icon };

    public UiAction Primary() => this with { IsPrimary = true };

    public UiAction Destructive() => this with { IsDestructive = true };

    /// <summary>The client asks the user first.</summary>
    public UiAction WithConfirm([ConstantExpected] string key, object? values = null) =>
        this with { Action = Action with { Confirm = new(key, values) } };
}

/// <summary>The three kinds of action. An app adds its own ready-made actions on top of these.</summary>
public static class UiActions
{
    public static UiAction Navigate(string id, Uri page) =>
        new() { Id = id, Action = new() { Kind = "navigate", Target = page.OriginalString } };

    /// <summary>Start playback of one thing: a movie, an episode.</summary>
    public static UiAction Play(Uri thing) =>
        new()
        {
            Id = "play",
            Title = "Play",
            Icon = Icons.Play,
            Action = new() { Kind = "play", Target = thing.OriginalString },
        };

    /// <summary>
    /// Play a list, and start at one item of it: the list first, the start item second.
    ///   UiActions.Play("album/album-1", startAt: "track/track-2")
    /// Both are names of things, the same form a component has in "shows".
    /// </summary>
    public static UiAction Play(string list, string startAt) =>
        new()
        {
            Id = "play",
            Title = "Play",
            Icon = Icons.Play,
            Action = new() { Kind = "play", Target = list, Body = new { startAt } },
        };

    /// <summary>
    /// Call one method of a controller. The verb and the address come from that method's own route label.
    ///   UiActions.Request&lt;UserDataController&gt;("like", nameof(UserDataController.Like), body, title.Type, title.Id)
    /// </summary>
    public static UiAction Request<TController>(string id, string method, object? body = null, params object[] ids)
        where TController : Microsoft.AspNetCore.Mvc.ControllerBase
    {
        ApiCall call = ApiLink.Call<TController>(method, ids);

        return Request(id, call.Verb, call.Address, body);
    }

    /// <summary>Call an address you got from a link: a plugin calls its own page.</summary>
    public static UiAction Request(string id, HttpMethod method, Uri address, object? body = null) =>
        new()
        {
            Id = id,
            Action = new() { Kind = "request", Method = method.Method, Target = address.OriginalString, Body = body },
        };
}

/// <summary>
/// The icons of the design system. One list, so an icon name is never typed in a page.
/// They are constants, so a label above a controller can name one: [InNavigation(..., Icons.WitchHat)].
/// </summary>
public static class Icons
{
    public const string Play = "mooooom-play";
    public const string Plus = "mooooom-plus";
    public const string Trash = "mooooom-trash";
    public const string Info = "mooooom-info";
    public const string Plugin = "mooooom-plugin";

    // The two names today's empty home sends (HomeService.cs:336, :349). They say a meaning, not a picture.
    public const string Library = "library";
    public const string Scanning = "scanning";

    // The names the navigation of the media server uses today.
    public const string Folder = "folder";
    public const string Collection = "collection1";
    public const string Sparkles = "sparkles";
    public const string WitchHat = "witchHat";
    public const string User = "user";
    public const string Heart = "heart";
    public const string BulletList = "bulletList";
    public const string Speaker = "speaker";
    public const string Disk = "disk";
    public const string Monitor = "monitor";
    public const string MovieClap = "movieClap";
    public const string NoteDouble = "noteDouble";
}
