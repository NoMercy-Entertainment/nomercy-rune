// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Components;
using NoMercy.Rune;

namespace ExamplePlugin;

// A PAGE THAT A PLUGIN GIVES. This file is plugin code: it knows the component library and nothing of the server.
// It is written like a page of the server: [Page], [Slot], [UpdateOn], and the same Component builders.
// The server serves it at /plugins/{the id the server holds for this plugin}/stations.
// The plugin does not choose that first part, and it does not put its own name or id in a page.

/// <summary>The data of this plugin. Its name is the name of the change: "RadioStation".</summary>
public sealed record RadioStation(string Id, string Name, string? Logo);

[Page("stations", Title = "Radio stations")]
public class RadioStationsPage : ComponentPage
{
    private static readonly RadioStation[] AllStations =
    [
        new("station-1", "Test Radio One", "/logo-station-1.png"),
        new("station-2", "Test Radio Two", null),
    ];

    [Slot]
    [UpdateOn<RadioStation>]
    public Grid Stations() => Component
        .Grid()
        .WithItems(AllStations.Select(StationCard));

    // A station is a card. A click plays it. Only a manager gets "Remove station" in the menu:
    // the page knows who asks, like a page of the server.
    private Card StationCard(RadioStation station)
    {
        Card card = Component
            .Card(station.Id, "radio", station.Name, LinkTo<RadioStationPage>(station.Id))
            .WithPoster(station.Logo)
            .WithListen();

        return ClientInfo.Account.Can(Permission.Moderator) 
            ? card.WithMenu(RemoveStation(station)) 
            : card;
    }

    private UiAction RemoveStation(RadioStation station) =>
        UiActions
            .Request("remove_station", HttpMethod.Delete, LinkTo<RadioStationPage>(station.Id))
            .WithTitle("Remove station")
            .WithIcon(Icons.Trash)
            .Destructive();
}

// The page of one station. Its address is written once, here. Its slots are not part of this example.
[Page("stations/{id}")]
public class RadioStationPage : ComponentPage
{
}
