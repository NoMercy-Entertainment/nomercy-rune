// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Rune.Engine;

/// <summary>Behind the scenes: gives a component that shows one thing its own address, so a client can ask it alone.</summary>
/// <remarks>The slot, the part of the list it came in, and the thing: /books/Row?after=24&amp;only=book%2F42</remarks>
internal static class ComponentTargets
{
    public static void Assign(string slotLink, string? after, IEnumerable<ComponentData> components)
    {
        string partLink = after switch
        {
            null => slotLink,
            _ => SlotQuery.With(slotLink, SlotQuery.After, after),
        };

        AssignUnder(partLink, components);
    }

    /// <summary>The components that show the thing, at any depth. One inside another comes with the outer one.</summary>
    public static IEnumerable<ComponentData> Only(
        string thing,
        IEnumerable<ComponentData> components
    )
    {
        foreach (ComponentData component in components)
        {
            if (component.Props is not IHasId props)
                continue;

            if (props.Shows == thing)
            {
                yield return component;
                continue;
            }

            foreach (ComponentData inner in Only(thing, props.Children))
                yield return inner;
        }
    }

    private static void AssignUnder(string partLink, IEnumerable<ComponentData> components)
    {
        foreach (IHasId props in components.Select(component => component.Props).OfType<IHasId>())
        {
            if (props.Shows is { } thing)
                props.SetTarget(
                    new(SlotQuery.With(partLink, SlotQuery.Only, thing), UriKind.Relative)
                );

            AssignUnder(partLink, props.Children);
        }
    }
}
