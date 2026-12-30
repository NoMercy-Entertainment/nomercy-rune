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
    private const string PreviewId = "preview";
    private const string CatalogProvider = "catalog";
    private const string ProductKey = "product/2";

    private static JObject Wire(UiAction action) => JObject.Parse(RuneJson.Write(action));

    [Fact]
    public void Share_GivenAUrl_WritesKindShareWithTheUrlAsTarget()
    {
        JObject wire = Wire(UiActions.Share("share", new Uri("https://example.com/item/1")));

        Assert.Equal("share", (string?)wire["action"]!["kind"]);
        Assert.Equal("https://example.com/item/1", (string?)wire["action"]!["target"]);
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
    public void WithImage_GivenAnAddress_WritesItBesideTheTitle()
    {
        MediaSource source = new(CatalogProvider, ProductKey);

        JObject wire = Wire(UiActions.Play(PreviewId, source).WithImage("/logo.png"));

        Assert.Equal("/logo.png", (string?)wire["image"]);
    }

    [Fact]
    public void Play_GivenSources_WritesProviderAndKeyForEach()
    {
        JObject wire = Wire(UiActions.Play(PreviewId, new MediaSource(CatalogProvider, ProductKey)));
        JToken? action = wire["action"];
        JToken? source = action?["sources"]?[0];

        Assert.Equal("play", (string?)action?["kind"]);
        Assert.Equal(CatalogProvider, (string?)source?["provider"]);
        Assert.Equal(ProductKey, (string?)source?["key"]);
    }

    [Fact]
    public void Navigate_AfterTheNewKinds_KeepsItsShapeWithoutTheNewFields()
    {
        JObject wire = Wire(UiActions.Navigate("go", new Uri("/item/1", UriKind.Relative)));

        Assert.Null(wire["action"]!["items"]);
        Assert.Null(wire["action"]!["sources"]);
        Assert.Null(wire["action"]!["thenOpen"]);
    }

    [Fact]
    public void ThenOpen_GivenAPage_WritesItBesideTheRequest()
    {
        UiAction delete = UiActions
            .Request("delete", HttpMethod.Delete, new Uri("/lists/1", UriKind.Relative))
            .ThenOpen(new Uri("/lists", UriKind.Relative));

        JObject wire = Wire(delete);

        Assert.Equal("/lists/1", (string?)wire["action"]!["target"]);
        Assert.Equal("/lists", (string?)wire["action"]!["thenOpen"]);
    }
}
