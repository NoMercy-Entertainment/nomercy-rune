// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Http;
using NoMercy.Rune;

namespace NoMercy.Api.Components;

// A TV app that does not send the device header yet asks for ?version=lolomo.
public sealed class LolomoDevice : IOldClientDevice
{
    public IReadOnlySet<string> QueryKeys { get; } = new HashSet<string> { "version" };

    public Device? Read(HttpRequest request) =>
        request.Query["version"] == "lolomo" ? new(Screen.Tv, Input.Dpad, new HashSet<string>()) : null;
}
