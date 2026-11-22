// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Components;

// Small values that more than one media component shows: the age rating and the colors of the artwork.
// Raw values only. The client turns them into what the user sees.

/// <summary>The age rating of a title in the country of the user: "TV-14", with the picture of its badge.</summary>
public sealed record ContentRating(string Rating, string Country, string? Image = null);

/// <summary>The main colors of one picture, as hex: "#1a2b3c". The client colors its glow and its text with them.</summary>
public sealed record ImageColors(string Primary, string LightVibrant, string DarkVibrant, string LightMuted, string DarkMuted);

/// <summary>The colors of the artwork of one title. A picture that is not there has no colors.</summary>
public sealed record ColorPalette(ImageColors? Poster = null, ImageColors? Backdrop = null, ImageColors? Logo = null);
