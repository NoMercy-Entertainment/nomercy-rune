// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Api.Controllers.V1.Media;
using NoMercy.Api.Controllers.V1.Music;
using NoMercy.Components;
using NoMercy.Rune;
using NoMercy.Database.Models;

namespace NoMercy.Api.Components;

// THE ACTIONS OF THE MEDIA SERVER. One list. A page picks from it and never builds an action by hand.
// No verb and no address is typed here. Each action names the controller method it calls;
// the verb and the address come from the route label on that method.

public static class MediaActions
{
    /// <summary>Calls UserDataController.Like. A favorite gets the way back.</summary>
    public static UiAction Like(MediaTitle title)
    {
        UiAction like = UiActions
            .Request<UserDataController>("like", nameof(UserDataController.Like), new { value = !title.IsFavorite }, title.Type, title.Id)
            .WithIcon(Icons.Heart);

        return title.IsFavorite ? like.WithTitle("Remove from favorites") : like.WithTitle("Add to favorites");
    }

    /// <summary>Calls UserDataController.WatchList.</summary>
    public static UiAction AddToWatchList(MediaTitle title) =>
        UiActions
            .Request<UserDataController>("add_to_watch_list", nameof(UserDataController.WatchList), new { add = true }, title.Type, title.Id)
            .WithTitle("Add to watch list")
            .WithIcon(Icons.Plus);

    /// <summary>Calls PlaylistsController.Create. The form sends its fields as the body.</summary>
    public static UiAction CreatePlaylist() =>
        UiActions
            .Request<PlaylistsController>("create_playlist", nameof(PlaylistsController.Create))
            .WithTitle("Create playlist")
            .WithIcon(Icons.Plus);

    /// <summary>Opens the start page of Music.</summary>
    public static UiAction OpenMusic() =>
        UiActions.Navigate("open_music", PageLink.Of<StartController>()).WithTitle("Open Music").Primary();

    /// <summary>Opens the libraries page of the dashboard.</summary>
    public static UiAction AddLibrary() =>
        UiActions.Navigate("add_library", Links.DashboardLibraries).WithTitle("Add library").Primary();

    /// <summary>Calls UserDataController.RemoveContinue.</summary>
    public static UiAction RemoveFromContinueWatching(MediaTitle title) =>
        UiActions
            .Request<UserDataController>(
                "remove_continue_watching",
                nameof(UserDataController.RemoveContinue),
                new { id = title.Id.ToString(), type = title.Type }
            )
            .WithTitle("Remove from continue watching")
            .WithIcon(Icons.Trash)
            .Destructive()
            .WithConfirm("Are you sure you want to remove this from continue watching?");
}
