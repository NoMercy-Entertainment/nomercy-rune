// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE LIST (NMList) IS IN THIS FILE.
// Components under each other: the tracks of an album. Its title, its items and its parts: ItemList.cs.
//
//   Component.List().WithItems(trackRows)

public sealed class List : ItemList<List>
{
    public override string Type => ComponentTypes.List;
}
