// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Components.Engine;

// BEHIND THE SCENES. You never open this file to write a page.
//
// Every component gets an id that says where it is:
//
//   /home/continue#NMCarousel/NMCard:tv/37136
//   └ the slot ──┘ └ the row ┘ └ the card of show 37136
//
// The same content gets the same id on every request. So:
//   - a client keeps a card it already shows when the slot loads again
//   - a test or a tool can point at one card on every client
//
// The part of one component is, in this order:
//   1. the name the page gave it:      .WithId("trending")
//   2. its type and the thing it shows: NMCard:tv/37136
//   3. its type:                        NMCarousel
// Two neighbours with the same part: the second gets ~2, the third ~3.

internal static class ComponentIds
{
    public static void Assign(string slotLink, IEnumerable<NmComponent> components) => AssignUnder(slotLink + "#", components);

    private static void AssignUnder(string prefix, IEnumerable<NmComponent> components)
    {
        Dictionary<string, int> seen = [];

        foreach (NmComponent component in components)
        {
            if (component.Props is not IHasId props)
                continue;

            int count = seen[props.IdPart] = seen.GetValueOrDefault(props.IdPart) + 1;
            string id = prefix + (count == 1 ? props.IdPart : $"{props.IdPart}~{count}");

            props.SetId(id);
            AssignUnder(id + "/", props.Children);
        }
    }
}
