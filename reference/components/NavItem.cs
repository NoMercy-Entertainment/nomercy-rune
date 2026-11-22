// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE NAVIGATION ITEM (NMNavItem) IS IN THIS FILE.
// One entry of the navigation: a title, an icon, and the page it opens.
// How it looks (a bottom bar, a sidebar, a row on a TV) is for the client.
//
// A page in the navigation needs no code: [InNavigation] on its controller makes the entry.
// You build one by hand only for an entry that comes from data: a library, a plugin page.
//
//   Component.NavItem(Words.Verbatim(library.Title), Icons.Monitor, PageLink.Of<LibraryController>(library.Id))

public sealed class NavItem(Text title, string icon, Uri link) : Component<NavItem>
{
    public override string Type => ComponentTypes.NavItem;

    // 1. THE SCHEMA

    public Text Title => title;
    public string Icon => icon;
    public Uri Link => link;

    /// <summary>A small number on the entry: 3 new items.</summary>
    public int? Badge { get; private set; }

    // 2. THE OPTIONS

    public NavItem WithBadge(int? count) => With(() => Badge = count);

    // 3. THE DEFAULTS: no buttons, no menu. A click opens the link.
}
