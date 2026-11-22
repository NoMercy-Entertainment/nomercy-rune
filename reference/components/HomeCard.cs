// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE HOME CARD (NMHomeCard) IS IN THIS FILE.
// The featured title on top of a page. Desktop: a wide banner. Phone: a tall card.
// TV: the backdrop behind the rows. The client decides how. The data is the same.
//
//   Component.HomeCard(mediaId, mediaType, title, link)   what it cannot be without
//       .WithBackdrop(...)                                everything else: one line each

public sealed class HomeCard(string mediaId, string mediaType, string title, Uri link) : Component<HomeCard>
{
    public override string Type => ComponentTypes.HomeCard;

    // 1. THE SCHEMA

    public string MediaId => mediaId;
    public string MediaType => mediaType;
    public string Title => title;
    public Uri Link => link;
    public override string Shows => MediaName.Of(mediaType, mediaId);

    public string? Overview { get; private set; }
    public int? Year { get; private set; }
    public int? Duration { get; private set; }
    public string? Backdrop { get; private set; }
    public string? Poster { get; private set; }

    /// <summary>The poster has no title printed on it. Then the client draws the logo or the title.</summary>
    public bool? PosterIsTextless { get; private set; }

    public string? Logo { get; private set; }

    /// <summary>The id of the trailer, when there is one.</summary>
    public string? VideoId { get; private set; }

    public ContentRating? Rating { get; private set; }
    public ColorPalette? ColorPalette { get; private set; }

    // 2. THE OPTIONS

    public HomeCard WithOverview(string? overview) => With(() => Overview = overview);

    public HomeCard WithYear(int? year) => With(() => Year = year);

    public HomeCard WithDuration(int? seconds) => With(() => Duration = seconds);

    public HomeCard WithBackdrop(string? backdrop) => With(() => Backdrop = backdrop);

    public HomeCard WithPoster(string? poster, bool isTextless = false) =>
        With(() => (Poster, PosterIsTextless) = (poster, isTextless ? true : null));

    public HomeCard WithLogo(string? logo) => With(() => Logo = logo);

    public HomeCard WithTrailer(string? videoId) => With(() => VideoId = videoId);

    public HomeCard WithRating(ContentRating? rating) => With(() => Rating = rating);

    public HomeCard WithColors(ColorPalette? colors) => With(() => ColorPalette = colors);

    // 3. THE DEFAULTS: two buttons every home card has.

    protected override IEnumerable<UiAction> DefaultActions() =>
        [
            PlayActions.Play(Link).Primary(),
            UiActions.Navigate("more_info", Link).WithTitle("More info").WithIcon(Icons.Info),
        ];
}
