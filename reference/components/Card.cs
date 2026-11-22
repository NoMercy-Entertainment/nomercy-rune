// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE MEDIA CARD (NMCard) IS IN THIS FILE.
//
//   Component.Card(mediaId, mediaType, title, link)   what a card cannot be without
//       .WithPoster(...)                              everything else: one line each
//
// A With... that gets no value does nothing.

public sealed class Card(string mediaId, string mediaType, string title, Uri link) : Component<Card>
{
    public override string Type => ComponentTypes.Card;

    // 1. THE SCHEMA: what goes over the wire. MediaId here is mediaId there.

    /// <summary>The id of the title: the movie id, the show id.</summary>
    public string MediaId => mediaId;

    /// <summary>"movie", "tv", "collection" or "special".</summary>
    public string MediaType => mediaType;

    public string Title => title;

    /// <summary>The page of the title.</summary>
    public Uri Link => link;

    public override string Shows => MediaName.Of(mediaType, mediaId);

    public string? TitleSort { get; private set; }
    public string? Overview { get; private set; }
    public int? Year { get; private set; }

    /// <summary>In seconds. The client formats it.</summary>
    public int? Duration { get; private set; }

    public string? Poster { get; private set; }
    public string? Backdrop { get; private set; }
    public string? Logo { get; private set; }
    public int? HaveItems { get; private set; }
    public int? NumberOfItems { get; private set; }

    /// <summary>How far the user is: 0 to 100. The client draws the bar.</summary>
    public double? Percentage { get; private set; }

    /// <summary>The user marked this title as a favorite. The client draws the heart.</summary>
    public bool? IsFavorite { get; private set; }

    /// <summary>A second line under the title: the role of a person, the number of items of a group.</summary>
    public Text? Subtitle { get; private set; }

    public ContentRating? Rating { get; private set; }
    public ColorPalette? ColorPalette { get; private set; }

    /// <summary>When the title came into the library, in UTC. The client shows "new" from it.</summary>
    public DateTime? CreatedAt { get; private set; }

    // WHAT A CLICK DOES. One rule for every client:
    //   the component has a primary button  ->  the click runs that button
    //   it has none                         ->  the click opens Link
    // So there is no "watch" flag and no second link. A TV draws its hero from the focused card,
    // so the card carries what the hero needs too: overview, backdrop, logo, rating, colors.

    // 2. THE OPTIONS

    public Card WithTitleSort(string? titleSort) => With(() => TitleSort = titleSort);

    public Card WithOverview(string? overview) => With(() => Overview = overview);

    public Card WithYear(int? year) => With(() => Year = year);

    public Card WithDuration(int? seconds) => With(() => Duration = seconds);

    public Card WithPoster(string? poster) => With(() => Poster = poster);

    public Card WithBackdrop(string? backdrop) => With(() => Backdrop = backdrop);

    public Card WithLogo(string? logo) => With(() => Logo = logo);

    public Card WithItemCount(int? have, int? total) => With(() => (HaveItems, NumberOfItems) = (have, total));

    public Card WithProgress(double? percentage) => With(() => Percentage = percentage);

    public Card WithFavorite(bool isFavorite) => With(() => IsFavorite = isFavorite ? true : null);

    public Card WithSubtitle(Text? subtitle) => With(() => Subtitle = subtitle);

    public Card WithRating(ContentRating? rating) => With(() => Rating = rating);

    public Card WithColors(ColorPalette? colors) => With(() => ColorPalette = colors);

    public Card WithCreatedAt(DateTime? createdAt) => With(() => CreatedAt = createdAt);

    /// <summary>A click starts playback. The page of the title stays in Link.</summary>
    public Card WithWatch() => WithActions(PlayActions.Play(Link).Primary());

    /// <summary>The same for sound: a radio station is listened to, not watched. A click starts playback.</summary>
    public Card WithListen() => WithActions(PlayActions.Play(Link).Primary());

    // 3. THE DEFAULTS: no buttons, no menu. A page or an app gives them: WithMenu(...).
}
