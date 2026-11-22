// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using NoMercy.Rune;

namespace NoMercy.Components;

// EVERYTHING ABOUT THE FORM (NMForm) AND ITS TEXT FIELD (NMTextField) IS IN THIS FILE.
//
//   Component.Form()
//       .WithFields(Component.TextField("name").WithLabel("Name").Required())
//       .WithSubmit(MediaActions.CreatePlaylist())
//
// The client sends the values of the fields, by field name, as the body of the submit action:
//   POST /music/playlists  { "name": "Road trip" }
// A wrong value: the server answers 422 with a text per field name. The client shows it under that field.
// The client keeps what the user typed when the server pushes an update.

public sealed class Form : Component<Form>
{
    public override string Type => ComponentTypes.Form;

    // 1. THE SCHEMA

    public Text? Title { get; private set; }

    public IReadOnlyList<ComponentData> Fields { get; private set; } = [];

    /// <summary>The button that sends the form. A "request" action.</summary>
    public UiAction? Submit { get; private set; }

    protected override IEnumerable<ComponentData> Children => Fields;

    // 2. THE OPTIONS

    public Form WithTitle([ConstantExpected] string key, object? values = null) => With(() => Title = new(key, values));

    public Form WithFields(params IComponent?[] fields) =>
        With(() => Fields = [.. fields.Select(field => field?.Build()).OfType<ComponentData>()]);

    public Form WithSubmit(UiAction submit) => With(() => Submit = submit.Primary());

    // 3. THE DEFAULTS: a form without fields is left out.

    protected override bool IsEmpty => Fields.Count == 0;
}

public sealed class TextField(string name) : Component<TextField>
{
    public override string Type => ComponentTypes.TextField;

    // 1. THE SCHEMA

    /// <summary>The name of the value in the body of the submit: "name".</summary>
    public string Name => name;

    public Text? Label { get; private set; }

    /// <summary>What is in the field when the form opens.</summary>
    public string? Value { get; private set; }

    public bool? IsRequired { get; private set; }
    public int? MaxLength { get; private set; }

    // A field is told from its neighbours by its name: NMTextField:name.
    protected override string? IdName => name;

    // 2. THE OPTIONS

    // The visible label of the field. It hides the base WithLabel, which names the component for a screen reader.
    public new TextField WithLabel([ConstantExpected] string key, object? values = null) => With(() => Label = new(key, values));

    public TextField WithValue(string? value) => With(() => Value = value);

    public TextField Required() => With(() => IsRequired = true);

    public TextField WithMaxLength(int? maxLength) => With(() => MaxLength = maxLength);
}
