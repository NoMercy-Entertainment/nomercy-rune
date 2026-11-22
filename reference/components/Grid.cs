// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE GRID (NMGrid) IS IN THIS FILE.
// Many components in rows and columns. The client decides how many columns fit.
// Its title, its items and its parts: ItemList.cs.
//
//   Component.Grid().WithItems(cards).WithMoreAfter(titles.After)

public sealed class Grid : ItemList<Grid>
{
    public override string Type => ComponentTypes.Grid;
}
