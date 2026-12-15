// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Newtonsoft.Json.Linq;
using NoMercy.Rune.Engine;

namespace NoMercy.Rune.Tests;

// The three actions a client runs by itself: share, menu and play. None of them calls the server.
public sealed class ClientRunActionsTests
{
    private static JObject Wire(UiAction action) => JObject.Parse(RuneJson.Write(action));

    [Fact]
    public void Share_GivenAUrl_WritesKindShareWithTheUrlAsTarget()
    {
        JObject wire = Wire(UiActions.Share("share", new Uri("https://example.com/movie/1")));

        Assert.Equal("share", (string?)wire["action"]!["kind"]);
        Assert.Equal("https://example.com/movie/1", (string?)wire["action"]!["target"]);
    }

    [Fact]
    public void Menu_GivenItems_WritesEachItemAsItsOwnAction()
    {
        UiAction menu = UiActions.Menu(
            "more",
            UiActions.Navigate("a", new Uri("/a", UriKind.Relative)),
            UiActions.Share("b", new Uri("https://example.com/b"))
        );

        JObject wire = Wire(menu);

        Assert.Equal("menu", (string?)wire["action"]!["kind"]);
        Assert.Equal(["a", "b"], wire["action"]!["items"]!.Select(item => (string?)item["id"]));
        Assert.Equal("share", (string?)wire["action"]!["items"]![1]!["action"]!["kind"]);
    }

    [Fact]
    public void Play_GivenSources_WritesProviderAndKeyForEach()
    {
        JObject wire = Wire(UiActions.Play("trailer", new MediaSource("youtube", "abc123")));

        Assert.Equal("play", (string?)wire["action"]!["kind"]);
        Assert.Equal("youtube", (string?)wire["action"]!["sources"]![0]!["provider"]);
        Assert.Equal("abc123", (string?)wire["action"]!["sources"]![0]!["key"]);
    }

    [Fact]
    public void Navigate_AfterTheNewKinds_KeepsItsShapeWithoutTheNewFields()
    {
        JObject wire = Wire(UiActions.Navigate("go", new Uri("/movie/1", UriKind.Relative)));

        Assert.Null(wire["action"]!["items"]);
        Assert.Null(wire["action"]!["sources"]);
    }
}
