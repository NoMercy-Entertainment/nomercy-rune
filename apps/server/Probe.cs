// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// A probe for the compile check. Not part of the example.

using Rune.Examples.Shop;

namespace Probe;

// Does a variable as a translation key get refused.
public static class ConstantProbe
{
    // With CA1857 set to error, this line fails the build (proven 2026-11-21 on the same check):
    //   public static ShopRow FromVariable(string notAConstant) => new ShopRow().WithTitle(notAConstant);

    public static ShopRow FromConstant() => new ShopRow().WithTitle("Recently viewed");
}
