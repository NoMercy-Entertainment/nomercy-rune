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

    /// <summary>A longer explanation, read after the label.</summary>
    /// <summary>A longer explanation, read after the label.</summary>
    public Text? Description { get; init; }

    /// <summary>For a heading: 1 is the highest.</summary>
    public int? Level { get; init; }

    /// <summary>Whether the item is selected.</summary>
    public bool? Selected { get; init; }

    /// <summary>Whether the item is checked.</summary>
    public bool? Checked { get; init; }

    /// <summary>Whether the item is open: a menu or a section.</summary>
    public bool? Expanded { get; init; }

    /// <summary>Whether the item is not available now.</summary>
    public bool? Disabled { get; init; }

    /// <summary>Whether the item is loading.</summary>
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
    /// <summary>Whether the component can take focus.</summary>
    public bool? Focusable { get; init; }

    /// <summary>This component is one focus group: the arrow keys move inside it.</summary>
    public bool? Group { get; init; }

    /// <summary>Focus lands here first.</summary>
    public bool? Entry { get; init; }

    /// <summary>Focus stays inside this component: a dialog.</summary>
    public bool? Trap { get; init; }

    /// <summary>When this closes, focus returns to where it was.</summary>
    public bool? Restore { get; init; }

    /// <summary>Where this component sits in the focus order, when the list order is not enough.</summary>
    public int? Order { get; init; }
}

/// <summary>A component that holds a value the user can change.</summary>
public sealed record FieldRule
{
    /// <summary>The name of the value in the body of a submit.</summary>
    public required string Name { get; init; }

    /// <summary>The value the field holds now.</summary>
    public object? Value { get; init; }

    /// <summary>The kind of input: "date". Use a value of FieldTypes, or your own.</summary>
    public string? Type { get; init; }

    /// <summary>For a number or a range: the size of one step.</summary>
    public double? Step { get; init; }

    /// <summary>The user can give more than one value: a choice of many.</summary>
    public bool? Multiple { get; init; }

    /// <summary>The user can see the value and cannot change it.</summary>
    public bool? ReadOnly { get; init; }

    /// <summary>A hint shown while the field is empty.</summary>
    public Text? Placeholder { get; init; }

    /// <summary>For a choice: what the user can pick.</summary>
    public IReadOnlyList<FieldOption>? Options { get; init; }

    /// <summary>For a file: the kinds it takes, "image/*".</summary>
    public string? Accept { get; init; }

    /// <summary>The user must give a value.</summary>
    public bool? Required { get; init; }

    /// <summary>For a number: the lowest value allowed.</summary>
    public double? Min { get; init; }

    /// <summary>For a number: the highest value allowed.</summary>
    public double? Max { get; init; }

    /// <summary>For a date, a time or a dateTime: the first one allowed ("2026-01-31", "13:45", "2026-01-31T13:45:00").</summary>
    public string? MinDate { get; init; }

    /// <summary>For a date, a time or a dateTime: the last one allowed.</summary>
    public string? MaxDate { get; init; }

    /// <summary>For text: the fewest characters allowed.</summary>
    public int? MinLength { get; init; }

    /// <summary>For text: the most characters allowed.</summary>
    public int? MaxLength { get; init; }

    /// <summary>A pattern the client checks the text against. The server checks it again.</summary>
    public string? Pattern { get; init; }

    /// <summary>The rules of a field must fit its type: MinDate and MaxDate for dates, Min and Max for the rest.</summary>
    internal FieldRule Checked()
    {
        bool isDate = Type is FieldTypes.Date or FieldTypes.Time or FieldTypes.DateTime;

        if (!isDate && (MinDate is not null || MaxDate is not null))
            throw new InvalidOperationException(
                $"Field \"{Name}\": minDate and maxDate are for a date, a time or a dateTime, and its type is \"{Type}\"."
            );

        if (isDate && (Min is not null || Max is not null))
            throw new InvalidOperationException(
                $"Field \"{Name}\": min and max are for numbers. A {Type} takes minDate and maxDate."
            );

        return this;
    }
}

/// <summary>One thing the user can pick in a choice.</summary>
public sealed record FieldOption
{
    /// <summary>What the field holds when this is picked.</summary>
    public required string Value { get; init; }

    /// <summary>The text of the choice.</summary>
    public required Text Label { get; init; }

    /// <summary>The user cannot pick this choice now.</summary>
    public bool? Disabled { get; init; }
}

/// <summary>What kind of value a field holds. A client draws the input that fits. An app may use its own text.</summary>
public static class FieldTypes
{
    /// <summary>One line of text.</summary>
    public const string Text = "text";

    /// <summary>A number.</summary>
    public const string Number = "number";

    /// <summary>A day, written as year-month-day.</summary>
    public const string Date = "date";

    /// <summary>A time of day.</summary>
    public const string Time = "time";

    /// <summary>A day and a time of day.</summary>
    public const string DateTime = "dateTime";

    /// <summary>A color.</summary>
    public const string Color = "color";

    /// <summary>An email address.</summary>
    public const string Email = "email";

    /// <summary>A web address.</summary>
    public const string Url = "url";

    /// <summary>A secret the screen does not show.</summary>
    public const string Password = "password";

    /// <summary>Words to look for.</summary>
    public const string Search = "search";

    /// <summary>A phone number.</summary>
    public const string Phone = "phone";

    /// <summary>On or off.</summary>
    public const string Toggle = "toggle";

    /// <summary>One or more of the options.</summary>
    public const string Choice = "choice";

    /// <summary>A file from the device.</summary>
    public const string File = "file";

    /// <summary>A number picked on a scale between a minimum and a maximum.</summary>
    public const string Range = "range";

    /// <summary>Text of more than one line.</summary>
    public const string LongText = "longText";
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
    /// <summary>A button.</summary>
    public const string Button = "button";

    /// <summary>A link to another page.</summary>
    public const string Link = "link";

    /// <summary>A heading.</summary>
    public const string Heading = "heading";

    /// <summary>An image.</summary>
    public const string Image = "image";

    /// <summary>A list.</summary>
    public const string List = "list";

    /// <summary>One item of a list.</summary>
    public const string ListItem = "listItem";

    /// <summary>A table the user moves through by cell.</summary>
    public const string DataGrid = "grid";

    /// <summary>One row of a table.</summary>
    public const string Row = "row";

    /// <summary>A dialog.</summary>
    public const string Dialog = "dialog";

    /// <summary>A menu.</summary>
    public const string Menu = "menu";

    /// <summary>One item of a menu.</summary>
    public const string MenuItem = "menuItem";

    /// <summary>One tab.</summary>
    public const string Tab = "tab";

    /// <summary>The row of tabs.</summary>
    public const string TabList = "tabList";

    /// <summary>The content of one tab.</summary>
    public const string TabPanel = "tabPanel";

    /// <summary>A checkbox.</summary>
    public const string Checkbox = "checkbox";

    /// <summary>A switch.</summary>
    public const string Switch = "switch";

    /// <summary>A slider.</summary>
    public const string Slider = "slider";

    /// <summary>A text input.</summary>
    public const string TextBox = "textBox";

    /// <summary>A search input.</summary>
    public const string Search = "search";

    /// <summary>A group of navigation links.</summary>
    public const string Navigation = "navigation";

    /// <summary>A status message that is read out politely.</summary>
    public const string Status = "status";

    /// <summary>An urgent message that is read out at once.</summary>
    public const string Alert = "alert";

    /// <summary>A progress bar.</summary>
    public const string Progress = "progress";
}
