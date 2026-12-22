// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Security.Claims;
using Microsoft.AspNetCore.Http;

namespace NoMercy.Rune.Tests;

public sealed class ClientInfoReaderTests
{
    private sealed class NoPermissions : IAccountPermissions
    {
        public IReadOnlySet<string> For(ClaimsPrincipal user) => new HashSet<string>();
    }

    private static string LanguageOf(params string[] acceptLanguage)
    {
        DefaultHttpContext http = new();
        if (acceptLanguage.Length > 0)
            http.Request.Headers.AcceptLanguage = acceptLanguage;

        return new ClientInfoReader(new NoPermissions(), []).Read(http).Language;
    }

    [Theory]
    [InlineData("nl-NL,nl;q=0.9,en;q=0.8", "nl")]
    [InlineData("en;q=0.5,nl;q=0.9", "nl")]
    [InlineData("fr", "fr")]
    [InlineData("pt_BR", "pt")]
    [InlineData("NL-nl", "nl")]
    [InlineData("*", "en")]
    [InlineData("", "en")]
    public void Read_TakesTheBestLanguageOfTheAcceptLanguageHeader(string header, string language)
    {
        Assert.Equal(language, LanguageOf(header));
    }

    [Fact]
    public void Read_NoHeader_IsEnglish()
    {
        Assert.Equal("en", LanguageOf());
    }

    [Fact]
    public void Read_HeaderSplitByTheServerMiddleware_TakesTheLanguagePart()
    {
        Assert.Equal("nl", LanguageOf("nl", "NL"));
    }
}
