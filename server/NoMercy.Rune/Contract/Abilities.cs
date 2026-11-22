// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Rune;

// THE ABILITIES every component can have, on top of what it shows: what the user can do (On),
// what a screen reader says (A11y), where focus goes (Focus) and the value it holds (Field).
// All of them are optional. One that is not set is not on the wire. The list is abilities.tsv.

/// <summary>What a screen reader and the platform's accessibility tools need to know.</summary>
public sealed record Accessibility
{
    /// <summary>What it is: "button". Use a value of Roles, or your own.</summary>
    public string? Role { get; init; }

    /// <summary>What it is called. A component that can be acted on gets its DefaultLabel when this is not set.</summary>
    public Text? Label { get; init; }

    public Text? Description { get; init; }

    /// <summary>For a heading: 1 is the highest.</summary>
    public int? Level { get; init; }

    public bool? Selected { get; init; }

    public bool? Checked { get; init; }

    public bool? Expanded { get; init; }

    public bool? Disabled { get; init; }

    public bool? Busy { get; init; }

    /// <summary>The current item of its set: the open page in a menu.</summary>
    public bool? Current { get; init; }

    /// <summary>Left out of what a screen reader sees.</summary>
    public bool? Hidden { get; init; }

    /// <summary>A change here is read out: "polite" waits for a pause, "assertive" interrupts.</summary>
    public string? Live { get; init; }

    /// <summary>The part of the component that names this one: the part given with WithId.</summary>
    public string? LabelledBy { get; init; }
}

/// <summary>Where focus goes. The client finds the next component from the order of the list.</summary>
public sealed record FocusRule
{
    public bool? Focusable { get; init; }

    /// <summary>This component is one focus group: the arrow keys move inside it.</summary>
    public bool? Group { get; init; }

    /// <summary>Focus lands here first.</summary>
    public bool? Entry { get; init; }

    /// <summary>Focus stays inside this component: a dialog.</summary>
    public bool? Trap { get; init; }

    /// <summary>When this closes, focus returns to where it was.</summary>
    public bool? Restore { get; init; }

    public int? Order { get; init; }
}

/// <summary>A component that holds a value the user can change.</summary>
public sealed record FieldRule
{
    /// <summary>The name of the value in the body of a submit.</summary>
    public required string Name { get; init; }

    public object? Value { get; init; }

    public bool? Required { get; init; }

    public double? Min { get; init; }

    public double? Max { get; init; }

    public int? MinLength { get; init; }

    public int? MaxLength { get; init; }

    /// <summary>A pattern the client checks the text against. The server checks it again.</summary>
    public string? Pattern { get; init; }
}

/// <summary>What the user does to a component. A key of "on". An app may use its own text.</summary>
public static class Triggers
{
    /// <summary>The user clicks, taps or presses the select key.</summary>
    public const string Press = "press";

    /// <summary>The user holds the press.</summary>
    public const string LongPress = "longPress";

    /// <summary>The user right clicks or presses the menu key.</summary>
    public const string Secondary = "secondary";

    /// <summary>Focus arrives on the component.</summary>
    public const string Focus = "focus";

    /// <summary>Focus leaves the component.</summary>
    public const string Blur = "blur";

    /// <summary>The pointer rests on the component.</summary>
    public const string Hover = "hover";

    /// <summary>The user changes the value of a field.</summary>
    public const string Change = "change";

    /// <summary>The user sends a form.</summary>
    public const string Submit = "submit";

    /// <summary>The component scrolls into view.</summary>
    public const string Visible = "visible";

    /// <summary>The user scrolls near the end of a list.</summary>
    public const string NearEnd = "nearEnd";

    /// <summary>The user drags the component.</summary>
    public const string Drag = "drag";

    /// <summary>The user drops something on the component.</summary>
    public const string Drop = "drop";

    /// <summary>The user presses a key: Key("delete").</summary>
    public static string Key(string name) => $"key:{name}";

    /// <summary>The user swipes in a direction: Swipe("left").</summary>
    public static string Swipe(string direction) => $"swipe:{direction}";
}

/// <summary>The common roles. An app may use its own text.</summary>
public static class Roles
{
    public const string Button = "button";
    public const string Link = "link";
    public const string Heading = "heading";
    public const string Image = "image";
    public const string List = "list";
    public const string ListItem = "listItem";
    public const string DataGrid = "grid";
    public const string Row = "row";
    public const string Dialog = "dialog";
    public const string Menu = "menu";
    public const string MenuItem = "menuItem";
    public const string Tab = "tab";
    public const string TabList = "tabList";
    public const string TabPanel = "tabPanel";
    public const string Checkbox = "checkbox";
    public const string Switch = "switch";
    public const string Slider = "slider";
    public const string TextBox = "textBox";
    public const string Search = "search";
    public const string Navigation = "navigation";
    public const string Status = "status";
    public const string Alert = "alert";
    public const string Progress = "progress";
}
