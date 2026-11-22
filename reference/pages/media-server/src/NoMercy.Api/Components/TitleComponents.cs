// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using NoMercy.Components;
using NoMercy.Rune;
using NoMercy.Database.Models;

namespace NoMercy.Api.Components;

// HOW A MOVIE OR A SHOW BECOMES A COMPONENT. One place for the whole media server.
// It adds two lines to the "Component." list of the library:
//
//   Component.Card(title)        the card in a row
//   Component.HomeCard(title)    the featured card on top of a page
//   Component.Card(episode)      the card of one episode
//   Component.TrackRow(track, album)   one song in the list of its album
//
// No title, no component.

public static class TitleComponents
{
    extension(Component)
    {
        [return: NotNullIfNotNull(nameof(title))]
        public static Card? Card(MediaTitle? title) =>
            title is null
                ? null
                : Component.Card(title.Id.ToString(), title.Type, title.Title, Links.To(title))
                    .WithOverview(title.Overview)
                    .WithYear(title.Year)
                    .WithDuration(title.Duration)
                    .WithTitleSort(title.TitleSort)
                    .WithPoster(title.Poster)
                    .WithBackdrop(title.Backdrop)
                    .WithLogo(title.Logo)
                    .WithRating(title.Rating)
                    .WithColors(title.Colors)
                    .WithCreatedAt(title.CreatedAt)
                    .WithItemCount(title.HaveItems, title.NumberOfItems)
                    .WithProgress(title.Percentage)
                    .WithFavorite(title.IsFavorite)
                    .WithMenu(MediaActions.AddToWatchList(title), MediaActions.Like(title));

        /// <summary>
        /// An episode is a card too: its still, its number, how far the user is.
        /// A click plays the show, and starts at this episode: the list first, the start item second.
        /// </summary>
        public static Card Card(Episode episode) =>
            Component.Card(episode.Id.ToString(), "episode", episode.Title, PageLink.Of<Controllers.V1.Media.TvShowController>(episode.ShowId))
                .WithSubtitle(new("Episode {number}", new { number = episode.Number }))
                .WithOverview(episode.Overview)
                .WithDuration(episode.Duration)
                .WithBackdrop(episode.Still)
                .WithProgress(episode.Percentage)
                .WithActions(PlayActions.Play(MediaName.Of("tv", episode.ShowId.ToString()), startAt: MediaName.Of("episode", episode.Id.ToString())).Primary());

        /// <summary>One song of an album. A click plays the album, and starts at this song.</summary>
        public static TrackRow TrackRow(Track track, Album album) =>
            Component.TrackRow(track.Id, track.Name, Links.To(album))
                .WithNumber(track.Number)
                .WithDuration(track.Duration)
                .WithCover(album.Cover)
                .WithArtists(track.Artists.Select(artist => new NamedLink(artist.Name, Links.To(artist))))
                .WithAlbum(new(album.Name, Links.To(album)))
                .WithFavorite(track.IsFavorite)
                .WithActions(PlayActions.Play(MediaName.Of("album", album.Id), startAt: MediaName.Of("track", track.Id)).Primary());

        [return: NotNullIfNotNull(nameof(title))]
        public static HomeCard? HomeCard(MediaTitle? title) =>
            title is null
                ? null
                : Component.HomeCard(title.Id.ToString(), title.Type, title.Title, Links.To(title))
                    .WithOverview(title.Overview)
                    .WithYear(title.Year)
                    .WithDuration(title.Duration)
                    .WithBackdrop(title.Backdrop)
                    .WithPoster(title.Poster, title.PosterIsTextless)
                    .WithLogo(title.Logo)
                    .WithRating(title.Rating)
                    .WithColors(title.Colors);
    }
}
