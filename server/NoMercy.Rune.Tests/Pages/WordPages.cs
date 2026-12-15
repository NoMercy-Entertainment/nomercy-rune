// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Rune.Tests.Pages;

// Pages of this assembly are compiled with the generator, as a host app is.

public sealed class Badge(Text title) : Component<Badge>
{
    public override string Type => "Badge";

    public Text Title => title;
}

[Words("Badge default")]
public sealed class DefaultBadge(Text title) : Component<DefaultBadge>
{
    public override string Type => "DefaultBadge";

    public Text Title => title;
}

public static class BadgeTexts
{
    public static Badge Helped() => new("From a helper");
}

/// <summary>One slot of every way a key gets into a page. The runtime walk and the word table must find the same keys.</summary>
[Page("shelf/{id}")]
public sealed class ShelfPage : PageController
{
    private const string Shown = "From a constant";

    [Slot]
    public Badge Literal() => new("From a literal");

    [Slot]
    public Badge Constant() => new(Shown);

    [Slot]
    public Badge WithValues(int count) => new(new Text("{count} seasons", new { count }));

    [Slot]
    public Badge Helper() => BadgeTexts.Helped();

    [Slot]
    public Badge Data() => new(Words.Verbatim("Provider data"));

    [Slot]
    public DefaultBadge Default() => new("Own title");
}

/// <summary>A page whose first slot cannot be built here. The table must answer without calling it.</summary>
[Page("boom")]
public sealed class BoomPage : PageController
{
    public static bool Ran { get; set; }

    [Slot]
    public Badge Explodes()
    {
        Ran = true;
        throw new InvalidOperationException("a query that should not run");
    }

    [Slot]
    public Badge Fine() => new("Kept key");
}

/// <summary>A route value with a constraint: the link reads it by its name.</summary>
[Page("{kind:regex(^(movie|tv)$)}/{id}")]
public sealed class KindPage : PageController;
