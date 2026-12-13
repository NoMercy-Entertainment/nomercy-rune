// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace Rune.Tests;

// A PLAIN TEST COMPONENT. It shows one thing with a title. It has no look and knows nothing of the product.
// The test pages use it to prove that every ability works on any component an app writes.

public sealed class TestTile(string thing, Text title) : Component<TestTile>
{
    public override string Type => "TestTile";

    // 1. THE SCHEMA

    public Text Title => title;

    /// <summary>The thing this tile shows: "item/1".</summary>
    public override string? Shows => thing;

    // 3. THE DEFAULTS: a tile that can be acted on is called by its title.

    protected override Text? DefaultLabel => title;
}
