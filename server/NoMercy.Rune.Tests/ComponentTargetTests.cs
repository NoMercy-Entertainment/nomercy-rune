// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using NoMercy.Rune.Engine;
using NoMercy.Rune.Tests.Pages;

namespace NoMercy.Rune.Tests;

public sealed class ComponentTargetTests
{
    private static readonly MethodInfo Slot = typeof(PlainRowsPage).GetMethod(
        nameof(PlainRowsPage.Rows)
    )!;

    private static BadgeRow Books() =>
        new(
            "2",
            new Badge("One").WithShows("book/1"),
            new Badge("Two").WithShows("book/2"),
            new Badge("Loose")
        );

    private static PageSlot Asked(string link, string? after = null, string? only = null) =>
        PageRenderer.ToSlot(
            result: Books(),
            link: link,
            method: Slot,
            asked: new SlotQuery(AfterCursor: after, OnlyThing: only)
        );

    private static Badge[] BadgesOf(PageSlot slot)
    {
        BadgeRow row = Assert.IsType<BadgeRow>(Assert.Single(slot.Components).Props);

        return [.. row.Items.Select(item => Assert.IsType<Badge>(item.Props))];
    }

    [Fact]
    public void Slot_ComponentThatShowsAThing_HasItsOwnAddress()
    {
        Badge[] badges = BadgesOf(Asked("/shelf/Rows"));

        Assert.Equal(
            ["/shelf/Rows?only=book%2F1", "/shelf/Rows?only=book%2F2", null],
            badges.Select(badge => badge.Target?.OriginalString)
        );
    }

    [Fact]
    public void Slot_AskedWithAQueryInALaterPart_KeepsBothInTheAddress()
    {
        Badge[] badges = BadgesOf(Asked("/search/Rows?query=sea", after: "24"));

        Assert.Equal(
            "/search/Rows?query=sea&after=24&only=book%2F1",
            badges[0].Target?.OriginalString
        );
    }

    [Fact]
    public void Slot_OneThingAskedAlone_GivesThatComponentWithTheIdItHasInTheSlot()
    {
        Badge inTheSlot = BadgesOf(Asked("/shelf/Rows"))[1];

        PageSlot alone = Asked("/shelf/Rows", only: "book/2");
        Badge badge = Assert.IsType<Badge>(Assert.Single(alone.Components).Props);

        Assert.Equal("/shelf/Rows", alone.Link);
        Assert.Equal("Two", badge.Title.Key);
        Assert.Equal(inTheSlot.Id, badge.Id);
        Assert.Equal(inTheSlot.Target, badge.Target);
    }

    [Fact]
    public void Slot_AThingItDoesNotShow_GivesNothing() =>
        Assert.Empty(Asked("/shelf/Rows", only: "book/9").Components);
}
