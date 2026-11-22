// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Components;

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
