// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace Rune.Tests;

// The texts the test pages send that the shop does not. The English text is the key.

public static class TestTexts
{
    public static readonly IReadOnlyDictionary<string, string> Dutch = new Dictionary<string, string>
    {
        ["Add a product"] = "Product toevoegen",
        ["Ask the shop owner to add a product."] = "Vraag de eigenaar van de winkel om een product toe te voegen.",
        ["More info"] = "Meer info",
        ["Remove from favorites"] = "Uit favorieten halen",
    };
}
