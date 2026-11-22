// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace Rune.Tests;

// A PLAIN TEST COMPONENT with children. A group without items is left out.

public sealed class TestGroup : Component<TestGroup>
{
    public override string Type => "TestGroup";

    // 1. THE SCHEMA

    public Text? Title { get; private set; }

    [Accepts(typeof(TestTile), typeof(TestInput))]
    public IReadOnlyList<ComponentData> Items { get; private set; } = [];

    protected override IEnumerable<ComponentData> Children => Items;

    // 2. THE OPTIONS

    public TestGroup WithTitle(Text title) => With(() => Title = title);

    /// <summary>The items. An item that is null, or has nothing to show, is skipped.</summary>
    public TestGroup WithItems(params IComponent?[] items) =>
        With(() => Items = [.. items.Select(item => item?.Build()).OfType<ComponentData>()]);

    // 3. THE DEFAULTS

    protected override Text? DefaultLabel => Title;

    protected override bool IsEmpty => Items.Count == 0;
}
