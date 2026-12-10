// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using NoMercy.Rune;

namespace Rune.Examples.Shop;

// A FORM: a title and its inputs. What a submit sends is the Submit trigger: .WithOn(Triggers.Submit, action).

public sealed class ShopForm : Component<ShopForm>
{
    public override string Type => "ShopForm";

    // 1. THE SCHEMA

    public Text? Title { get; private set; }

    [Accepts(typeof(ShopInput))]
    public IReadOnlyList<ComponentData> Fields { get; private set; } = [];

    protected override IEnumerable<ComponentData> Children => Fields;

    // 2. THE OPTIONS

    public ShopForm WithTitle([ConstantExpected] string key) => With(() => Title = new(key));

    public ShopForm WithFields(params ShopInput[] fields) =>
        With(() => Fields = [.. fields.Select(field => field.Build()).OfType<ComponentData>()]);

    // 3. THE DEFAULTS

    protected override Text? DefaultLabel => Title;
}
