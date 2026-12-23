// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Rune.Tests.Pages;

public abstract class RowsPage : PageController
{
    [Slot]
    public Badge Rows() => new("Rows");
}

/// <summary>A page that adds one slot after the slots of its base.</summary>
[Page("rows/plain")]
public sealed class PlainRowsPage : RowsPage
{
    [Slot]
    public Badge Footer() => new("Footer");
}

/// <summary>A page whose own head stands above the slots of its base.</summary>
[Page("rows/headed")]
public sealed class HeadedRowsPage : RowsPage
{
    [Slot(Order = -1)]
    public Badge Head() => new("Head");

    [Slot]
    public Badge Footer() => new("Footer");
}
