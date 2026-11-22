// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

// THE CLOSED LIST. A component that is not in this list does not exist, on any client.
// This example shows the three the home page uses. The full list is one line per component.

/// <summary>The name of one title, the same everywhere: "tv/37136".</summary>
public static class MediaName
{
    public static string Of(string mediaType, string mediaId) => $"{mediaType}/{mediaId}";
}

public static class ComponentTypes
{
    public const string Carousel = "NMCarousel";
    public const string Grid = "NMGrid";
    public const string List = "NMList";
    public const string TrackRow = "NMTrackRow";
    public const string Form = "NMForm";
    public const string TextField = "NMTextField";
    public const string Card = "NMCard";
    public const string HomeCard = "NMHomeCard";
    public const string EmptyState = "NMEmptyState";
    public const string NavItem = "NMNavItem";
}
