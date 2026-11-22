// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace Rune.Tests;

// A PLAIN TEST COMPONENT for a value. Its name, value and rules are the Field ability: AsField(...).

public sealed class TestInput(Text title) : Component<TestInput>
{
    public override string Type => "TestInput";

    // 1. THE SCHEMA

    public Text Title => title;

    // 3. THE DEFAULTS

    protected override Text? DefaultLabel => title;
}
