// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using System.Runtime.CompilerServices;

namespace NoMercy.Rune;

/// <summary>
/// The components a parent takes as children, written once on the property that holds them:
///   [Accepts(typeof(Tile), typeof(Input))] public IReadOnlyList&lt;ComponentData&gt; Items { get; private set; }
/// Any other child fails when the parent is built. The contract file lists the wire names, so every client knows them.
/// A property without this attribute takes any component.
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class AcceptsAttribute(params Type[] components) : Attribute
{
    /// <summary>The wire names of the accepted components, sorted.</summary>
    public IReadOnlyList<string> WireNames { get; } = [.. components.Select(WireNameOf).Order(StringComparer.Ordinal)];

    /// <summary>The name on the wire of a component class.</summary>
    internal static string WireNameOf(Type type) =>
        (type.IsAbstract || !typeof(IComponent).IsAssignableFrom(type)) switch
        {
            true => throw new InvalidOperationException($"[Accepts] takes components, and {type.Name} is not one."),
            false => ((IComponent)RuntimeHelpers.GetUninitializedObject(type)).Type
        };

    /// <summary>The properties of a component class that name their children, with the wire names they take.</summary>
    internal static (PropertyInfo Property, IReadOnlyList<string> Names)[] RulesOf(Type parent) =>
    [
        .. parent
            .GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .Select(property => (Property: property, Rule: property.GetCustomAttribute<AcceptsAttribute>()))
            .Where(entry => entry.Rule is not null)
            .Select(entry => (entry.Property, entry.Rule!.WireNames)),
    ];

    /// <summary>The children a property holds now: one, a list, or none.</summary>
    internal static IEnumerable<ComponentData> ChildrenOf(PropertyInfo property, object parent) =>
        property.GetValue(parent) switch
        {
            ComponentData one => [one],
            IEnumerable<ComponentData> many => many,
            _ => [],
        };
}
