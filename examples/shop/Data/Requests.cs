// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace Rune.Examples.Shop;

// THE BODIES THE WRITES OF THE SHOP TAKE.

/// <summary>A write that names one product: { "id": "1" }.</summary>
public sealed record ProductRequest(string Id);

/// <summary>A like: { "value": true }.</summary>
public sealed record ProductLikeRequest(bool Value);

/// <summary>The new list form: { "name": "Weekend" }.</summary>
public sealed record ListRequest(string? Name);
