// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace NoMercy.Components;

/// <summary>The action of this app that starts playback. The engine knows only its own kinds.</summary>
public static class PlayActions
{
    /// <summary>Start playback of one thing: a movie, an episode.</summary>
    public static UiAction Play(Uri thing) =>
        new()
        {
            Id = "play",
            Title = "Play",
            Icon = Icons.Play,
            Action = new() { Kind = "play", Target = thing.OriginalString },
        };

    /// <summary>
    /// Play a list, and start at one item of it: the list first, the start item second.
    ///   PlayActions.Play("album/album-1", startAt: "track/track-2")
    /// Both are names of things, the same form a component has in "shows".
    /// </summary>
    public static UiAction Play(string list, string startAt) =>
        new()
        {
            Id = "play",
            Title = "Play",
            Icon = Icons.Play,
            Action = new() { Kind = "play", Target = list, Body = new { startAt } },
        };
}
