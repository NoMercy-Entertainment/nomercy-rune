// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Rune.Tests.Pages;

/// <summary>A row of badges that comes in parts.</summary>
public sealed class BadgeRow(string? after, params Badge[] badges) : Component<BadgeRow>, IHasNext
{
    public override string Type => "BadgeRow";

    public IReadOnlyList<ComponentData> Items { get; } =
    [.. badges.Select(badge => badge.Build()).OfType<ComponentData>()];

    public Uri? Next { get; private set; }

    string? IHasNext.After => after;

    void IHasNext.SetNext(Uri next) => Next = next;

    protected override IEnumerable<ComponentData> Children => Items;
}
