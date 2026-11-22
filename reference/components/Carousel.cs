// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE CAROUSEL (NMCarousel) IS IN THIS FILE.
// A horizontal row of components with a title.

public class Carousel : Component<Carousel>
{
    public override string Type => ComponentTypes.Carousel;

    // 1. THE SCHEMA

    public Text? Title { get; private set; }

    /// <summary>The page with all items of this row. The client shows "See all".</summary>
    public Uri? MoreLink { get; private set; }

    public IReadOnlyList<ComponentData> Items { get; private set; } = [];

    // A row with a "See all" page is told from its neighbours by that page: NMCarousel:genres/28.
    protected override string? IdName => MoreLink?.OriginalString.Trim('/');

    protected override IEnumerable<ComponentData> Children => Items;

    // 2. THE OPTIONS

    /// <summary>A translated title. The English text is the translation key.</summary>
    public Carousel WithTitle([ConstantExpected] string key, object? values = null) =>
        With(() => Title = new(key, values));

    /// <summary>A title that is data: WithTitle(Words.Verbatim(genre.Name)).</summary>
    public Carousel WithTitle(Text title) => With(() => Title = title);

    public Carousel WithMoreLink(Uri? link) => With(() => MoreLink = link);

    /// <summary>The items. An item that is null, or has nothing to show, is skipped.</summary>
    public Carousel WithItems(IEnumerable<IComponent?> items) =>
        With(() => Items = [.. items.Select(item => item?.Build()).OfType<ComponentData>()]);

    // 3. THE DEFAULTS: no buttons, no menu. A carousel without items is left out.

    protected override bool IsEmpty => Items.Count == 0;
}
