// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE TRACK ROW (NMTrackRow) IS IN THIS FILE.
// One song in a list: its number, its name, who made it, how long it is.
//
//   Component.TrackRow(trackId, title, link)   what it cannot be without
//       .WithArtists(...)                      everything else: one line each
//
// A click runs its primary button. The app gives it: play this song, inside its list.

/// <summary>A name with the page it opens: an artist, an album.</summary>
public sealed record NamedLink(string Name, Uri Link);

public sealed class TrackRow(string trackId, string title, Uri link) : Component<TrackRow>
{
    public override string Type => ComponentTypes.TrackRow;

    // 1. THE SCHEMA

    public string TrackId => trackId;
    public string Title => title;

    /// <summary>The page the song belongs to: its album.</summary>
    public Uri Link => link;

    public override string Shows => $"track/{trackId}";

    /// <summary>Its place on the album.</summary>
    public int? Number { get; private set; }

    /// <summary>In seconds. The client formats it.</summary>
    public int? Duration { get; private set; }

    public string? Cover { get; private set; }
    public IReadOnlyList<NamedLink>? Artists { get; private set; }
    public NamedLink? Album { get; private set; }
    public bool? IsFavorite { get; private set; }

    // 2. THE OPTIONS

    public TrackRow WithNumber(int? number) => With(() => Number = number);

    public TrackRow WithDuration(int? seconds) => With(() => Duration = seconds);

    public TrackRow WithCover(string? cover) => With(() => Cover = cover);

    public TrackRow WithArtists(IEnumerable<NamedLink> artists) =>
        With(() => Artists = artists.ToList() is { Count: > 0 } list ? list : null);

    public TrackRow WithAlbum(NamedLink? album) => With(() => Album = album);

    public TrackRow WithFavorite(bool isFavorite) => With(() => IsFavorite = isFavorite ? true : null);

    // 3. THE DEFAULTS: no buttons, no menu. The app gives the play button: WithActions(...).
}
