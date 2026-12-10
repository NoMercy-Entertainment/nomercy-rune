// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune;

namespace Rune.Examples.Shop;

// ONE INPUT OF A FORM. Its name, value and rules are the Field ability: AsField(...).

public sealed class ShopInput(Text title) : Component<ShopInput>
{
    public override string Type => "ShopInput";

    // 1. THE SCHEMA

    public Text Title => title;

    // 3. THE DEFAULTS

    protected override Text? DefaultLabel => title;
}
