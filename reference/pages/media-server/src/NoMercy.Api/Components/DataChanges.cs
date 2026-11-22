// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Components;
using NoMercy.Rune;
using NoMercy.Events;
using NoMercy.Database.Models;
using NoMercy.Events.Library;
using NoMercy.Events.Media;

namespace NoMercy.Api.Components;

// WHAT THE CLIENTS HEAR WHEN SHARED DATA CHANGES. One list for the whole media server.
// It listens to the events of the data. So it does not matter who changed the data:
// a manager, a library scan, a plugin. No controller has to remember it.

public class DataChanges(IEventBus events, IChangePublisher clients)
{
    public void Start()
    {
        events.Subscribe<TitleDeletedEvent>(TitleDeleted);
        events.Subscribe<MediaAddedEvent>(MediaAdded);
    }

    // A new title is in a library: a scan found it, or a manager added it.
    // Every slot with [UpdateOn<Library>] loads again, also the ones that are empty now.
    private Task MediaAdded(MediaAddedEvent added) => clients.ToEveryone(NmChange.Of<Library>());

    // The show is gone for everyone. Every client takes its cards out, in every slot.
    private Task TitleDeleted(TitleDeletedEvent deleted) =>
        clients.ToEveryone(NmChange.Gone(MediaName.Of(deleted.Type, deleted.Id)));
}
