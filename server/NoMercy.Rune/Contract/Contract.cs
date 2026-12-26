// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Rune;

// THE CONTRACT. What goes over the wire, for every page, every component, every client.
// Real answers of the server are in contract/*.json.
//
// ONE RULE FOR NAMES: a field is named once, here in C#. On the wire it is the same name in camelCase:
//   ProductId -> productId.   Kotlin and TypeScript use that same name. Nobody writes a wire name by hand.
// The library does this itself (Engine/RuneJson.cs). It does not depend on the settings of the server.

/// <summary>The answer of a page: its slots, top to bottom.</summary>
public sealed record PageAnswer
{
    /// <summary>The key of the page: ["home"].</summary>
    public required string[] Key { get; init; }

    /// <summary>The title of the page.</summary>
    public Text? Title { get; init; }

    /// <summary>The slots of the page, top to bottom.</summary>
    public required IReadOnlyList<PageSlot> Slots { get; init; }

    /// <summary>Every word the page can show, in the language the client asked for. The client needs no word file for it.</summary>
    public Translations? Words { get; init; }
}

/// <summary>
/// One place on a page: the answer of one [Slot] method. It is the unit the client stores and replaces.
/// It holds no looks. It holds an address, its update rules and the components.
/// A slot with no components is still there: the client draws nothing, and can fill it later.
/// </summary>
public sealed record PageSlot
{
    /// <summary>Its place in the client's query cache: ["home", "continue"]. The parts of its address.</summary>
    public required string[] Key { get; init; }

    /// <summary>Its own address. A GET on it answers with this slot, fresh.</summary>
    public required string Link { get; init; }

    /// <summary>
    /// What this slot was asked with: { "query": "game" }. When it is there, the app asks the slot again
    /// with the QUERY verb and this body, not with GET.
    /// </summary>
    public object? Body { get; init; }

    /// <summary>When the client replaces it with a fresh one. Each rule is one "when this happens".</summary>
    public IReadOnlyList<UpdateRule>? Update { get; init; }

    /// <summary>What it shows, top to bottom. Often one component. Empty when there is nothing to show.</summary>
    public required IReadOnlyList<ComponentData> Components { get; init; }

    /// <summary>
    /// The plugin that made this slot: the id the server holds for that install, "01K0000000000000000000RD01".
    /// Never a name, and never a value the plugin sends: the app shows the name from the server's plugin list.
    /// Not there: the server made the slot.
    /// </summary>
    public string? Plugin { get; init; }
}

/// <summary>One "when this happens, replace the slot".</summary>
public sealed record UpdateRule
{
    /// <summary>
    /// "pageLoad": each time the page is shown.
    /// "interval": on a timer.
    /// "changed":  when the server says this data changed, after a write or over the socket.
    /// </summary>
    public required string When { get; init; }

    /// <summary>For "interval".</summary>
    public int? IntervalMs { get; init; }

    /// <summary>For "changed": the name of the data, "UserData".</summary>
    public string? Data { get; init; }
}

/// <summary>One component on the wire.</summary>
public sealed record ComponentData
{
    /// <summary>Which component draws it: "Row". From the closed list.</summary>
    public required string Component { get; init; }

    /// <summary>The component's own fields. Flat: no extra "data" level.</summary>
    public required object Props { get; init; }
}

/// <summary>What happens on a click. Five kinds. Every client knows all five.</summary>
public sealed record ActionData
{
    /// <summary>"navigate", "request", "share", "menu" and "play" are the engine's. An app adds its own kinds.</summary>
    public required string Kind { get; init; }

    /// <summary>The page, the title to play, or the API address.</summary>
    public required string Target { get; init; }

    /// <summary>For "request": GET, QUERY, POST, PUT, PATCH or DELETE.</summary>
    /// <remarks>A QUERY to the link of a slot on the open page asks that slot again; its answer replaces the slot.</remarks>
    public string? Method { get; init; }

    /// <summary>For "request": the body.</summary>
    public object? Body { get; init; }

    /// <summary>The client asks the user this first.</summary>
    public Text? Confirm { get; init; }

    /// <summary>For "menu": the choices. Each one runs as its own action.</summary>
    public IReadOnlyList<UiAction>? Items { get; init; }

    /// <summary>For "play": what the app's player can play. The client hides the button when the app has no player.</summary>
    public IReadOnlyList<MediaSource>? Sources { get; init; }

    /// <summary>For "request": the page the client opens when the write worked. A page that deletes its own thing is gone.</summary>
    public string? ThenOpen { get; init; }
}

/// <summary>One thing to play: the provider ("youtube") and its key for that thing.</summary>
public sealed record MediaSource(string Provider, string Key);

/// <summary>The answer of a write that worked (POST, PUT, PATCH, DELETE). A write that failed answers with a Problem.</summary>
public sealed record WriteAnswer
{
    /// <summary>The result of the write. It is "ok" when the write worked.</summary>
    public string Status { get; init; } = "ok";

    /// <summary>What the client shows the user.</summary>
    public Text? Message { get; init; }

    /// <summary>What the write did to the data. The server sends the same over the socket to other devices.</summary>
    public Change? Change { get; init; }

    /// <summary>The words of the message, in the language the client asked for.</summary>
    public Translations? Words { get; init; }
}

/// <summary>
/// What happened to the data. The client acts on it with the smallest step that is correct.
///
/// "removed": one thing is gone. The client takes its component out of every slot that shows that data.
///            No request. Did that leave a slot with nothing? Then that slot loads again, one time.
///            The answer of that request is taken as it is, also when it is empty. So it cannot loop.
/// "updated": one thing changed: a like, the progress of one title.
///            Every slot that shows that thing loads again. The other slots are not touched.
///            The ids are stable, so the client keeps every card that did not change.
/// "changed": the data changed in a way the client cannot apply itself.
///            Every slot with that "changed" rule loads again.
/// </summary>
public sealed record Change
{
    /// <summary>The things that are gone, each with the data it was part of.</summary>
    public IReadOnlyList<Removed>? Removed { get; init; }

    /// <summary>The things that changed: ["book/42"]. The same value a component has in "shows".</summary>
    public IReadOnlyList<string>? Updated { get; init; }

    /// <summary>The names of the data: ["UserData"].</summary>
    public IReadOnlyList<string>? Changed { get; init; }

    /// <summary>The thing does not exist any more: a deleted show. It goes out of every slot.</summary>
    public static Change Gone(string shows) => new() { Removed = [new() { Shows = shows }] };

    /// <summary>The thing is out of one kind of data: out of the user's continue watching. It stays elsewhere.</summary>
    public static Change RemovedFrom<TData>(string shows) =>
        new() { Removed = [new() { Shows = shows, Data = typeof(TData).Name }] };

    /// <summary>One thing changed: the slots that show it load again.</summary>
    public static Change UpdatedThing(string shows) => new() { Updated = [shows] };

    /// <summary>One kind of data changed: the slots that show it load again.</summary>
    public static Change Of<TData>() => new() { Changed = [typeof(TData).Name] };
}

/// <summary>
/// The texts of a server in one language. The app asks once, and fills every text of a component with it.
/// A key that is not in the table is shown as it is: the key is the English text.
/// </summary>
public sealed record Translations
{
    /// <summary>"nl". The language the server picked from what the app asked for.</summary>
    public required string Language { get; init; }

    /// <summary>The key, and its text in this language: "Continue watching" -> "Verder kijken".</summary>
    public required IReadOnlyDictionary<string, string> Texts { get; init; }
}

/// <summary>The texts of the server. The library finds the keys of a page itself and asks here.</summary>
public interface IPageTexts
{
    /// <summary>The text of a key in a language. Null, or the key itself: there is none, the key is shown.</summary>
    string? TextOf(string key, string language);

    /// <summary>Every form of a key, by its own key: a counted word has "key_one" and "key_other". One form when not written.</summary>
    IReadOnlyDictionary<string, string> TextsOf(string key, string language) =>
        TextOf(key, language) switch
        {
            null => new Dictionary<string, string>(),
            { } text => new Dictionary<string, string> { [key] = text },
        };
}

/// <summary>One thing that is gone.</summary>
public sealed record Removed
{
    /// <summary>The thing: "book/42". The same value a component has in "shows".</summary>
    public required string Shows { get; init; }

    /// <summary>
    /// With a name ("UserData"): only slots with that "changed" rule are touched.
    /// Without: every slot. The thing does not exist any more.
    /// </summary>
    public string? Data { get; init; }
}
