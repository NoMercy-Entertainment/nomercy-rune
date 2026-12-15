// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using NoMercy.Rune.Engine;
using NoMercy.Rune.Tests.Pages;
using NoMercy.Rune.Tests.Support;

namespace NoMercy.Rune.Tests;

public sealed class TranslationsTests
{
    private sealed class DutchTexts : IPageTexts
    {
        public string? TextOf(string key, string language) => "nl:" + key;
    }

    private static readonly ClientInfo Client = new(
        new("", new HashSet<string>()),
        new(Screen.Desktop, Input.Pointer, new HashSet<string>()),
        "nl",
        "NL"
    );

    private static async Task<Translations> Ask(PageController page)
    {
        ServiceCollection services = new();
        services.AddSingleton<IPageTexts>(new DutchTexts());
        page.ControllerContext = new()
        {
            HttpContext = new DefaultHttpContext
            {
                RequestServices = services.BuildServiceProvider(),
            },
            RouteData = new(),
        };

        return await new PageRenderer(Client).Translations(page, new Dictionary<string, object?>());
    }

    [Fact]
    public async Task Translations_PageWithATable_AnswersWithoutCallingASlot()
    {
        BoomPage.Ran = false;

        Translations answer = await Ask(new BoomPage());

        Assert.False(BoomPage.Ran);
        Assert.Equal(["Kept key"], answer.Texts.Keys.ToArray());
        Assert.Equal("nl:Kept key", answer.Texts["Kept key"]);
    }

    [Fact]
    public async Task Translations_PageWithoutATable_StillBuildsTheSlotsAndAnswers()
    {
        Assembly old = RuneCompilation.Load(
            """
            [Page("old")]
            public sealed class OldPage : PageController
            {
                public static bool Ran { get; set; }

                [Slot] public Chip Built() { Ran = true; return new("Old plugin key"); }
            }
            """,
            withGenerator: false
        );
        Type page = old.GetType("OldPage", throwOnError: true)!;

        Translations answer = await Ask((PageController)Activator.CreateInstance(page)!);

        Assert.Null(PageWords.Declared(page));
        Assert.True((bool)page.GetProperty("Ran")!.GetValue(null)!);
        Assert.Equal(["Old plugin key"], answer.Texts.Keys.ToArray());
    }

    [Fact]
    public void Table_EveryKeyTheRuntimeWalkFinds_IsInTheTableAndTheOtherWayRound()
    {
        ShelfPage page = new();
        IEnumerable<string> walked = typeof(ShelfPage)
            .GetMethods()
            .Where(PageRenderer.IsSlot)
            .SelectMany(slot =>
            {
                object? built = slot.Invoke(
                    page,
                    slot.GetParameters()
                        .Select(parameter =>
                            parameter.ParameterType.IsValueType
                                ? Activator.CreateInstance(parameter.ParameterType)
                                : null
                        )
                        .ToArray()
                );

                return PageWords
                    .In(built)
                    .Concat(PageWords.OfType(PageWords.ComponentOf(slot.ReturnType)));
            });

        Assert.Equal(
            walked.Distinct().Order(StringComparer.Ordinal),
            PageWords.Declared(typeof(ShelfPage))
        );
    }

    [Fact]
    public void Table_OfTheShelfPage_HoldsEveryWayAKeyEntersAPage() =>
        Assert.Equal(
            [
                "Badge default",
                "From a constant",
                "From a helper",
                "From a literal",
                "Own title",
                "{count} seasons",
            ],
            PageWords.Declared(typeof(ShelfPage))
        );
}
