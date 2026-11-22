// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// A probe for the compile check. Not part of the example.

using NoMercy.Components;
using NoMercy.Rune;

namespace Probe;

// Does a variable as a translation key get refused.
public static class ConstantProbe
{
    // Proven 2026-11-21: with CA1857 set to error, this line fails the build:
    //   public static Carousel FromVariable(string notAConstant) => Component.Carousel().WithTitle(notAConstant);
    //   Probe.cs(13,96): error CA1857: The argument should be a constant

    public static Carousel FromConstant() => Component.Carousel().WithTitle("Continue watching");
}
