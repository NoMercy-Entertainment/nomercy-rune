// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

/// <summary>The list of all components. Type "Component." and the editor shows what exists.</summary>
public static class Component
{
    public static Carousel Carousel() => new();

    public static Grid Grid() => new();

    public static List List() => new();

    public static TrackRow TrackRow(string trackId, string title, Uri link) => new(trackId, title, link);

    public static Form Form() => new();

    public static TextField TextField(string name) => new(name);

    public static Card Card(string mediaId, string mediaType, string title, Uri link) => new(mediaId, mediaType, title, link);

    public static HomeCard HomeCard(string mediaId, string mediaType, string title, Uri link) => new(mediaId, mediaType, title, link);

    public static EmptyState EmptyState() => new();

    /// <summary>A navigation entry that comes from data: a library, a plugin page.</summary>
    public static NavItem NavItem(Text title, string icon, Uri link) => new(title, icon, link);
}
