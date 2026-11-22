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

// EVERYTHING ABOUT THE EMPTY STATE (NMEmptyState) IS IN THIS FILE.
// A short message where content would be. You give it to .WhenEmpty(...).

public class EmptyState : Component<EmptyState>
{
    public override string Type => ComponentTypes.EmptyState;

    // 1. THE SCHEMA

    public Text? Title { get; private set; }

    public Text? Description { get; private set; }

    public string? Icon { get; private set; }

    // 2. THE OPTIONS

    public EmptyState WithTitle([ConstantExpected] string key, object? values = null) =>
        With(() => Title = new(key, values));

    // The message below the title. It hides the base WithDescription, which describes the component for a screen reader.
    public new EmptyState WithDescription([ConstantExpected] string key, object? values = null) =>
        With(() => Description = new(key, values));

    public EmptyState WithIcon([ConstantExpected] string icon) => With(() => Icon = icon);

    // 3. THE DEFAULTS: no buttons, no menu. Give it a button with WithActions(...).
}
