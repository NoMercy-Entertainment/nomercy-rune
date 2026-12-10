// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Rune;
using Rune.Examples.Shop;
using Rune.Tests;

namespace Rune.DevServer;

// The texts of this host: the shop's and the test pages'. The app asks once and fills every text itself.
[ApiController]
[Route("api/v{version:apiVersion}/translations")]
[Authorize]
public class TranslationsController : ComponentController
{
    private static readonly IReadOnlyDictionary<string, string> Dutch = ShopTexts.Dutch
        .Concat(TestTexts.Dutch.Where(text => !ShopTexts.Dutch.ContainsKey(text.Key)))
        .ToDictionary();

    [HttpGet]
    public Translations Texts() =>
        new()
        {
            Language = ClientInfo.Language,
            Texts = ClientInfo.Language switch
            {
                "nl" => Dutch,
                _ => new Dictionary<string, string>(),
            },
        };
}
