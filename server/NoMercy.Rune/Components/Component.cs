// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using Newtonsoft.Json;

namespace NoMercy.Components;

// What every component has. You read this file once.
// After that, one component is one file: Card.cs, HomeCard.cs, Carousel.cs.
//
// ONE WAY TO BUILD: Component.Card(what it cannot be without).WithPoster(...).WithMenu(...)
//
// ONE RULE FOR MISSING DATA: nothing in, nothing out.
//   - a With... that gets no value      -> does nothing
//   - data that is null                 -> no component      (title?.ToCard())
//   - a null item in a list             -> skipped           (WithItems)
//   - a component with nothing to show  -> left out          (IsEmpty)
//   - you want something in its place   -> .WhenEmpty(x)

public interface IComponent
{
    /// <summary>The component on the wire. Null when there is nothing to show.</summary>
    NmComponent? Build();
}

/// <summary>The list of all components. Type "Component." and the editor shows what exists.</summary>
public static class Component
{
    public static Carousel Carousel() => new();

    public static Grid Grid() => new();

    public static List List() => new();

    public static TrackRow TrackRow(string trackId, string title, Uri link) => new(trackId, title, link);

    public static Form Form() => new();

    public static TextField TextField(string name) => new(name);

    public static Card Card(string mediaId, string mediaType, string title, Uri link) => new(mediaId, mediaType, title, link);

    public static HomeCard HomeCard(string mediaId, string mediaType, string title, Uri link) => new(mediaId, mediaType, title, link);

    public static EmptyState EmptyState() => new();

    /// <summary>A navigation entry that comes from data: a library, a plugin page.</summary>
    public static NavItem NavItem(Text title, string icon, Uri link) => new(title, icon, link);
}

/// <summary>Behind the scenes: what the library needs to give a component its id.</summary>
internal interface IHasId
{
    string IdPart { get; }
    IEnumerable<NmComponent> Children { get; }
    void SetId(string id);
}

public abstract class Component<TSelf> : IComponent, IHasId
    where TSelf : Component<TSelf>
{
    /// <summary>The name of the component on the wire, from the closed list.</summary>
    [JsonIgnore]
    public abstract string Type { get; }

    // ---- 1. THE SCHEMA every component has ----

    /// <summary>
    /// Where this component is: its slot address, then its place in that slot.
    ///   /home/continue#NMCarousel/NMCard:tv/37136
    /// The same content always gets the same id, so a client keeps a card it already shows.
    /// The library makes it (Engine/ComponentIds.cs). Nobody types it.
    /// </summary>
    public string? Id { get; private set; }

    /// <summary>What tells this component from its neighbours: the thing it shows.</summary>
    [JsonIgnore]
    protected virtual string? IdName => Shows;

    /// <summary>The components inside this one. The library gives each of them its id.</summary>
    [JsonIgnore]
    protected virtual IEnumerable<NmComponent> Children => [];

    /// <summary>
    /// The thing this component shows: "tv/37136". A component that shows no single thing has none.
    /// When the server says that thing is gone, the client takes this component out.
    /// </summary>
    public virtual string? Shows => null;

    // No neighbour ids for the D-pad. Every client finds the next card from the order of the list
    // (no client reads a neighbour id for arrow keys today). The stable Id is the key of its focus memory.

    /// <summary>The buttons on the component.</summary>
    public IReadOnlyList<UiAction>? Actions { get; private set; }

    /// <summary>The menu. Web: right click. Phone: long press. TV: the menu key.</summary>
    public IReadOnlyList<UiAction>? Menu { get; private set; }

    // ---- 2. THE OPTIONS every component has ----

    /// <summary>
    /// Your own name for this component in its place, when it shows no single thing:
    ///   Component.Carousel().WithId("trending")  ->  /home/Genres#trending
    /// </summary>
    public TSelf WithId(string name) => With(() => _name = name);

    /// <summary>Replace the buttons. A button that is null is skipped: nothing in, nothing out.</summary>
    public TSelf WithActions(params UiAction?[] actions) => With(() => Actions = [.. actions.OfType<UiAction>()]);

    /// <summary>Replace the menu.</summary>
    public TSelf WithMenu(params UiAction[] menu) => With(() => Menu = menu);

    /// <summary>Keep the default menu and add to it.</summary>
    public TSelf AddToMenu(params UiAction[] extra) => With(() => Menu = [.. Menu ?? [.. DefaultMenu()], .. extra]);

    /// <summary>
    /// Keep the component only when this is true. Else it is left out.
    ///   Component.NavItem("Collections", ...).OnlyWhen(has.Movies)
    /// </summary>
    public TSelf OnlyWhen(bool condition) => With(() => _leftOut = !condition);

    /// <summary>When this component has nothing to show, show this in its place.</summary>
    public TSelf WhenEmpty(IComponent instead) => With(() => _whenEmpty = instead);

    // ---- 3. THE DEFAULTS a component can give ----

    /// <summary>The buttons a component has when the page says nothing.</summary>
    protected virtual IEnumerable<UiAction> DefaultActions() => [];

    /// <summary>The menu a component has when the page says nothing.</summary>
    protected virtual IEnumerable<UiAction> DefaultMenu() => [];

    /// <summary>True when there is nothing to show: a carousel without items.</summary>
    [JsonIgnore]
    protected virtual bool IsEmpty => false;

    // ---- Behind the scenes ----

    private IComponent? _whenEmpty;
    private bool _leftOut;
    private string? _name;

    string IHasId.IdPart => _name ?? (IdName is { } name ? $"{Type}:{name}" : Type);

    IEnumerable<NmComponent> IHasId.Children => Children;

    void IHasId.SetId(string id) => Id = id;

    protected TSelf With(Action change)
    {
        change();
        return (TSelf)this;
    }

    /// <summary>The component on the wire: its name, and itself as the props.</summary>
    public NmComponent? Build()
    {
        if (_leftOut)
            return null;

        if (IsEmpty)
            return _whenEmpty?.Build();

        Actions ??= NullWhenEmpty(DefaultActions());
        Menu ??= NullWhenEmpty(DefaultMenu());
        return new() { Component = Type, Props = this };
    }

    private static IReadOnlyList<UiAction>? NullWhenEmpty(IEnumerable<UiAction> actions) =>
        actions.ToList() is { Count: > 0 } list ? list : null;
}
