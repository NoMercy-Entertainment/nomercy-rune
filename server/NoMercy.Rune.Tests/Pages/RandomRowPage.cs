// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Rune.Tests.Pages;

/// <summary>A page that picks another book each time, unless one book is asked alone.</summary>
[Page("rows/random")]
public sealed class RandomRowPage : PageController
{
    public const string OtherPick = "book/1";

    [Slot]
    public Badge Pick() => new Badge("Pick").WithShows(AskedThing ?? OtherPick);
}
