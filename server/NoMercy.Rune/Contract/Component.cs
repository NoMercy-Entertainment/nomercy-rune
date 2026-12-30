// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using Newtonsoft.Json;

namespace NoMercy.Rune;

// What every component has. You read this file once.
// After that, one component is one file, in the app or the plugin that adds it.
//
// ONE WAY TO BUILD: a builder (what it cannot be without).WithX(...).WithY(...)
//
// ONE RULE FOR MISSING DATA: nothing in, nothing out.
//   - a With... that gets no value      -> does nothing
//   - data that is null                 -> no component      (title?.ToCard())
//   - a null item in a list             -> skipped           (WithItems)
//   - a component with nothing to show  -> left out          (IsEmpty)
//   - you want something in its place   -> .WhenEmpty(x)

/// <summary>A component of a page: it builds the data a client draws.</summary>
public interface IComponent
{
    /// <summary>The component on the wire. Null when there is nothing to show.</summary>
    ComponentData? Build();

    /// <summary>The name of the component on the wire, from the closed list.</summary>
    string Type { get; }
}

/// <summary>What the library needs to give a list the address of its next part.</summary>
public interface IHasNext
{
    /// <summary>The cursor after the last item shown, or null when there is no next part.</summary>
    string? After { get; }

    /// <summary>Sets the address of the next part of the list.</summary>
    void SetNext(Uri next);
}

/// <summary>A component that fits itself to who asks. The library calls it once, before the build.</summary>
public interface IForClient
{
    /// <summary>Fits the component to the client that asks.</summary>
    void For(ClientInfo client);
}

/// <summary>Behind the scenes: what the library needs to give a component its id and its own address.</summary>
internal interface IHasId
{
    string IdPart { get; }
    string? Shows { get; }
    IEnumerable<ComponentData> Children { get; }
    void SetId(string id);
    void SetTarget(Uri target);
}

/// <summary>The base of every component. Each With... method returns the same component, so calls chain.</summary>
/// <typeparam name="TSelf">The component itself, so a With... method returns its own type.</typeparam>
public abstract class Component<TSelf> : IComponent, IHasId
    where TSelf : Component<TSelf>
{
    /// <summary>The name of the component on the wire, from the closed list.</summary>
    [JsonIgnore]
    public abstract string Type { get; }

    // ---- 1. THE SCHEMA every component has ----

    /// <summary>
    /// Where this component is: its slot address, then its place in that slot.
    ///   /products/recent#Row/Tile:product/2
    /// The same content always gets the same id, so a client keeps a card it already shows.
    /// The library makes it (Engine/ComponentIds.cs). Nobody types it.
    /// </summary>
    public string? Id { get; private set; }

    /// <summary>What tells this component from its neighbours: the thing it shows.</summary>
    [JsonIgnore]
    protected virtual string? IdName => Shows;

    /// <summary>The components inside this one. The library gives each of them its id.</summary>
    [JsonIgnore]
    protected virtual IEnumerable<ComponentData> Children => [];

    /// <summary>
    /// The thing this component shows: "product/2". A component that shows no single thing has none.
    /// When the server says that thing is gone, the client takes this component out.
    /// When it says the thing changed, the client asks this one component again.
    /// </summary>
    public virtual string? Shows => _shows;

    /// <summary>The address of this one component, when it shows a thing: /products/recent?only=product%2F2</summary>
    public Uri? Target { get; private set; }

    // No neighbour ids for the D-pad. Every client finds the next card from the order of the list
    // (no client reads a neighbour id for arrow keys today). The stable Id is the key of its focus memory.

    /// <summary>The buttons on the component.</summary>
    public IReadOnlyList<UiAction>? Actions { get; private set; }

    /// <summary>The menu. Web: right click. Phone: long press. TV: the menu key.</summary>
    public IReadOnlyList<UiAction>? Menu { get; private set; }

    /// <summary>What happens on each trigger: "press", "longPress", "key:delete". The keys are in Triggers.</summary>
    public IReadOnlyDictionary<string, ActionData>? On { get; private set; }

    /// <summary>What a screen reader and the platform's accessibility tools need to know.</summary>
    public Accessibility? A11y { get; private set; }

    /// <summary>Where focus goes.</summary>
    public FocusRule? Focus { get; private set; }

    /// <summary>The value this component holds, when the user can change it.</summary>
    public FieldRule? Field { get; private set; }

    // ---- 2. THE OPTIONS every component has ----

    /// <summary>
    /// Your own name for this component in its place, when it shows no single thing:
    ///   builder.WithId("trending")  ->  /home/Departments#trending
    /// </summary>
    public TSelf WithId(string name) => With(() => _name = name);

    /// <summary>The one thing this component shows: builder.WithShows("product/2"). A change names it the same way.</summary>
    public TSelf WithShows(string? thing) => With(() => _shows = thing ?? _shows);

    /// <summary>Replace the buttons. A button that is null is skipped: nothing in, nothing out.</summary>
    public TSelf WithActions(params UiAction?[] actions) =>
        With(() => Actions = [.. actions.OfType<UiAction>()]);

    /// <summary>Replace the menu.</summary>
    public TSelf WithMenu(params UiAction[] menu) => With(() => Menu = menu);

    /// <summary>Keep the default menu and add to it.</summary>
    public TSelf AddToMenu(params UiAction[] extra) =>
        With(() => Menu = [.. Menu ?? [.. DefaultMenu()], .. extra]);

    /// <summary>
    /// Keep the component only when this is true. Else it is left out.
    ///   builder.OnlyWhen(has.Books)
    /// </summary>
    public TSelf OnlyWhen(bool condition) => With(() => _leftOut = !condition);

    /// <summary>When this component has nothing to show, show this in its place.</summary>
    public TSelf WhenEmpty(IComponent instead) => With(() => _whenEmpty = instead);

    /// <summary>What happens on a trigger: WithOn(Triggers.Press, action). The action's own kind and target are used.</summary>
    public TSelf WithOn(string trigger, UiAction action) => WithOn(trigger, action.Action);

    /// <summary>What happens on a trigger, as action data: WithOn(Triggers.Press, data).</summary>
    public TSelf WithOn(string trigger, ActionData action) =>
        With(() =>
            On = new Dictionary<string, ActionData>(On ?? new Dictionary<string, ActionData>())
            {
                [trigger] = action,
            }
        );

    /// <summary>What it is: WithRole(Roles.Button).</summary>
    public TSelf WithRole(string role) => WithA11y(a11y => a11y with { Role = role });

    /// <summary>What a screen reader calls it. Without it, a component that can be acted on uses its DefaultLabel.</summary>
    public TSelf WithA11yLabel([ConstantExpected] string key, object? values = null) =>
        WithA11y(a11y => a11y with { Label = new(key, values) });

    /// <summary>What a screen reader says after the label.</summary>
    public TSelf WithA11yDescription([ConstantExpected] string key, object? values = null) =>
        WithA11y(a11y => a11y with { Description = new(key, values) });

    /// <summary>Change the rest of the accessibility facts: WithA11y(a => a with { Selected = true }).</summary>
    public TSelf WithA11y(Func<Accessibility, Accessibility> change) =>
        With(() => A11y = change(A11y ?? new()));

    /// <summary>Focus can land on this component.</summary>
    public TSelf Focusable() => WithFocus(focus => focus with { Focusable = true });

    /// <summary>The arrow keys move inside this component.</summary>
    public TSelf AsFocusGroup() => WithFocus(focus => focus with { Group = true });

    /// <summary>Focus lands here first.</summary>
    public TSelf AsFocusEntry() => WithFocus(focus => focus with { Entry = true });

    /// <summary>Focus stays inside this component. Add Restore with WithFocus to send it back when this closes.</summary>
    public TSelf TrapsFocus() => WithFocus(focus => focus with { Trap = true });

    /// <summary>Change the rest of the focus rule: WithFocus(f => f with { Order = 2 }).</summary>
    public TSelf WithFocus(Func<FocusRule, FocusRule> change) =>
        With(() => Focus = change(Focus ?? new()));

    /// <summary>This component holds a value the user can change. The rules are optional.</summary>
    public TSelf AsField(
        string name,
        object? value = null,
        Func<FieldRule, FieldRule>? rules = null
    ) =>
        With(() =>
        {
            FieldRule field = new() { Name = name, Value = value };
            Field = rules switch
            {
                null => field,
                _ => rules(field).Checked(),
            };
        });

    // ---- 3. THE DEFAULTS a component can give ----

    /// <summary>The buttons a component has when the page says nothing.</summary>
    protected virtual IEnumerable<UiAction> DefaultActions() => [];

    /// <summary>The menu a component has when the page says nothing.</summary>
    protected virtual IEnumerable<UiAction> DefaultMenu() => [];

    /// <summary>The label a component that can be acted on gets when none is set: its title.</summary>
    [JsonIgnore]
    protected virtual Text? DefaultLabel => null;

    /// <summary>True when there is nothing to show: a carousel without items.</summary>
    [JsonIgnore]
    protected virtual bool IsEmpty => false;

    // ---- Behind the scenes ----

    // The properties marked [Accepts]: read once for each component class.
    private static readonly (PropertyInfo Property, IReadOnlyList<string> Names)[] Accepting =
        AcceptsAttribute.RulesOf(typeof(TSelf));

    private IComponent? _whenEmpty;
    private bool _leftOut;
    private string? _name;
    private string? _shows;

    string IHasId.IdPart =>
        _name
        ?? (
            IdName switch
            {
                { } name => $"{Type}:{name}",
                _ => Type,
            }
        );

    IEnumerable<ComponentData> IHasId.Children => Children;

    void IHasId.SetId(string id) => Id = id;

    void IHasId.SetTarget(Uri target) => Target = target;

    /// <summary>Runs a change on this component and returns it, so a With... method can chain.</summary>
    protected TSelf With(Action change)
    {
        change();
        return (TSelf)this;
    }

    /// <summary>The component on the wire: its name, and itself as the props.</summary>
    public ComponentData? Build()
    {
        RefuseChildrenItDoesNotTake();

        if (_leftOut)
            return null;

        if (IsEmpty)
            return _whenEmpty?.Build();

        Actions ??= NullWhenEmpty(DefaultActions());
        Menu ??= NullWhenEmpty(DefaultMenu());

        // A component the user can act on must have a name for a screen reader.
        if (
            (On is not null || Focus?.Focusable == true)
            && A11y?.Label is null
            && DefaultLabel is { } label
        )
            A11y = (A11y ?? new()) with { Label = label };

        return new() { Component = Type, Props = this };
    }

    // A child that a property marked [Accepts] does not list fails here, for every page: the wrong page never ships.
    private void RefuseChildrenItDoesNotTake()
    {
        foreach ((PropertyInfo property, IReadOnlyList<string> names) in Accepting)
        {
            foreach (ComponentData child in AcceptsAttribute.ChildrenOf(property, this))
            {
                if (!names.Contains(child.Component))
                {
                    string field = char.ToLowerInvariant(property.Name[0]) + property.Name[1..];

                    throw new InvalidOperationException(
                        $"\"{Type}\" does not take \"{child.Component}\" in \"{field}\". It takes: {string.Join(", ", names)}."
                    );
                }
            }
        }
    }

    private static IReadOnlyList<UiAction>? NullWhenEmpty(IEnumerable<UiAction> actions) =>
        actions.ToList() switch
        {
            { Count: > 0 } list => list,
            _ => null,
        };
}
