// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Rune.Tests.Support;

namespace NoMercy.Rune.Tests;

public sealed class PageWordsGeneratorTests
{
    private static IReadOnlyList<string>? WordsOf(string body) =>
        RuneCompilation.WordsOf(
            $$"""
            [Page("shelf")]
            public sealed class ShelfPage : PageController
            {
            {{body}}
            }
            """,
            "ShelfPage"
        );

    [Fact]
    public void Table_LiteralConvertedToText_HoldsTheLiteral() =>
        Assert.Equal(["Favorite"], WordsOf("""[Slot] public Chip Button() => new("Favorite");"""));

    [Fact]
    public void Table_ConstantConvertedToText_HoldsTheConstantValue() =>
        Assert.Equal(
            ["Watch list"],
            WordsOf(
                """
                private const string Label = "Watch list";
                [Slot] public Chip Button() => new(Label);
                """
            )
        );

    [Fact]
    public void Table_NewTextWithValues_HoldsTheKeyOnly() =>
        Assert.Equal(
            ["{count} items"],
            WordsOf(
                """
                [Slot] public Chip Items(int count) => new(new Text("{count} items", new { count }));
                """
            )
        );

    [Fact]
    public void Table_KeyGivenByName_HoldsTheKey() =>
        Assert.Equal(
            ["Named key"],
            WordsOf(
                """[Slot] public Chip Button() => new(new Text(Values: null, Key: "Named key"));"""
            )
        );

    [Fact]
    public void Table_StaticHelperHoldingAKey_HoldsTheKeyOfTheHelper() =>
        Assert.Equal(
            ["From helper"],
            RuneCompilation.WordsOf(
                """
                public static class Helpers { public static Chip Make() => new("From helper"); }
                [Page("shelf")]
                public sealed class ShelfPage : PageController
                {
                    [Slot] public Chip Button() => Helpers.Make();
                }
                """,
                "ShelfPage"
            )
        );

    [Fact]
    public void Table_PageThatHandsItsServicesToItsBase_HoldsTheWordsOfItsOwnMethods() =>
        Assert.Equal(
            ["From the override"],
            RuneCompilation.WordsOf(
                """
                public abstract class BasePage(string name) : PageController
                {
                    public string Name => name;
                    protected abstract Chip Make();
                    [Slot] public Chip Button() => Make();
                }
                [Page("shelf")]
                public sealed class ShelfPage(string name) : BasePage(name)
                {
                    protected override Chip Make() => new("From the override");
                }
                """,
                "ShelfPage"
            )
        );

    [Fact]
    public void Table_HelperCallingAHelper_HoldsEveryKeyDownTheChain()
    {
        IReadOnlyList<string>? words = RuneCompilation.WordsOf(
            """
            public static class Inner { public static Text Title() => "Inner key"; }
            public static class Outer { public static Chip Make() => new(Inner.Title()); }
            [Page("shelf")]
            public sealed class ShelfPage : PageController
            {
                [Slot] public Chip Button() => Outer.Make();
            }
            """,
            "ShelfPage"
        );

        Assert.Equal(["Inner key"], words);
    }

    private const string Forwarders = """
        private static Text Fwd([System.Diagnostics.CodeAnalysis.ConstantExpected] string key) => new Text(key);
        private static Text Fwd2([System.Diagnostics.CodeAnalysis.ConstantExpected] string key) => Fwd(key);
        """;

    [Fact]
    public void Table_ConstantExpectedForwarder_HoldsTheLiteralOfTheCall() =>
        Assert.Equal(
            ["Hello"],
            WordsOf(Forwarders + """[Slot] public Chip A() => new(Fwd("Hello"));""")
        );

    [Fact]
    public void Table_ChainOfTwoForwarders_HoldsTheLiteralOfTheOuterCall() =>
        Assert.Equal(
            ["Deep"],
            WordsOf(Forwarders + """[Slot] public Chip A() => new(Fwd2("Deep"));""")
        );

    [Fact]
    public void Table_ForwarderAndPlainKey_HoldBoth() =>
        Assert.Equal(
            ["Hello", "Other"],
            WordsOf(
                Forwarders
                    + """
                    [Slot] public Chip A() => new(Fwd("Hello"));
                    [Slot] public Chip B() => new("Other");
                    """
            )
        );

    [Fact]
    public void Table_ConstantExpectedParameterNotUsedAsAKey_LeavesItsLiteralOut() =>
        Assert.Equal(
            ["Fixed"],
            WordsOf(
                """
                private static Chip Plain([System.Diagnostics.CodeAnalysis.ConstantExpected] string name) => new("Fixed");
                [Slot] public Chip A() => Plain("home");
                """
            )
        );

    [Fact]
    public void Table_KeyHandedToAPackageMethod_HoldsTheKeyAndNotTheIcon() =>
        Assert.Equal(
            ["Play now"],
            WordsOf(
                """
                public UiAction Play(UiAction action) => action.WithTitle("Play now").WithIcon("star");
                """
            )
        );

    [Fact]
    public void Table_MakerPassedByName_HoldsTheWordsOfTheMaker() =>
        Assert.Equal(
            ["From the maker", "Marked on the maker"],
            WordsOf(
                """
                private static List<Chip> Rows(System.Func<Chip> make) => [make()];
                [Slot] public List<Chip> All() => Rows(Make);
                [Slot] public List<Chip> Far() => Rows(Makers.Make);
                """
                    + """
                    private static Chip Make() => new("From the maker");
                    private static class Makers
                    {
                        [Words("Marked on the maker")]
                        public static Chip Make() => new(Words.Verbatim("x"));
                    }
                    """
            )
        );

    [Fact]
    public void Table_WordsHeldInAFieldOfAnotherClass_AreHeld() =>
        Assert.Equal(
            ["First", "Second"],
            RuneCompilation.WordsOf(
                """
                public static class Names { public static readonly Text[] All = ["First", "Second"]; }
                [Page("shelf")]
                public sealed class ShelfPage : PageController
                {
                    [Slot] public Chip Button() => new(Names.All[0]);
                }
                """,
                "ShelfPage"
            )
        );

    [Fact]
    public void Table_VerbatimAndUntranslatedText_AreLeftOut() =>
        Assert.Equal(
            ["Kept"],
            WordsOf(
                """
                [Slot] public Chip Button(string name) => new(Words.Verbatim(name));
                [Slot] public Chip Other(string name) => new(new Text(name, Translate: false));
                [Slot] public Chip Fixed() => new(new Text("Not translated", null, false));
                [Slot] public Chip Kept() => new("Kept");
                """
            )
        );

    [Fact]
    public void Table_ComponentWithWordsAttribute_HoldsItsDefaultWords() =>
        Assert.Equal(
            ["Chip default", "Own title"],
            WordsOf("""[Slot] public LabeledChip Header() => new("Own title");""")
        );

    [Fact]
    public void Table_WordsOnSlotAndOnPage_AreHeld() =>
        Assert.Equal(
            ["Nothing yet", "Page level"],
            RuneCompilation.WordsOf(
                """
                [Page("shelf")]
                [Words("Page level")]
                public sealed class ShelfPage : PageController
                {
                    [Slot] [Words("Nothing yet")] public Chip Button() => new Chip(Words.Verbatim("x"));
                }
                """,
                "ShelfPage"
            )
        );

    [Fact]
    public void Table_TitleOfThePage_IsHeldAndItsRouteIsNot() =>
        Assert.Equal(
            ["Kept", "The shelf"],
            RuneCompilation.WordsOf(
                """
                [Page("shelf", Title = "The shelf")]
                public sealed class ShelfPage : PageController
                {
                    [Slot] public Chip Button() => new("Kept");
                }
                """,
                "ShelfPage"
            )
        );

    [Fact]
    public void Table_SameKeyTwice_IsHeldOnceAndKeysAreSorted() =>
        Assert.Equal(
            ["Alpha", "Beta", "alpha"],
            WordsOf(
                """
                [Slot] public Chip One() => new("Beta");
                [Slot] public Chip Two() => new("alpha");
                [Slot] public Chip Three() => new("Alpha");
                [Slot] public Chip Four() => new("Beta");
                """
            )
        );

    [Fact]
    public void Table_ConditionOfTwoConstants_HoldsBoth() =>
        Assert.Equal(
            ["No", "Yes"],
            WordsOf("""[Slot] public Chip Button(bool on) => new(on ? "Yes" : "No");""")
        );

    [Fact]
    public void Table_TaskAndListOfComponents_HoldsTheComponentWords() =>
        Assert.Equal(
            ["Chip default"],
            WordsOf(
                """[Slot] public Task<List<LabeledChip>> Header() => Task.FromResult(new List<LabeledChip>());"""
            )
        );

    [Fact]
    public void Generated_OneLiteral_IsTheExactTable()
    {
        IReadOnlyDictionary<string, string> files = RuneCompilation.Generated(
            """
            [Page("shelf")]
            public sealed class ShelfPage : PageController
            {
                [Slot] public Chip Button() => new("Say \"hi\"");
            }
            """
        );

        Assert.Equal(["ShelfPage.Words.g.cs"], files.Keys.ToArray());
        Assert.Equal(
            """
            // <auto-generated/>
            #nullable enable

            [assembly: global::NoMercy.Rune.PageWordTable("ShelfPage", typeof(global::NoMercy.Rune.Generated.ShelfPage_Words))]

            namespace NoMercy.Rune.Generated
            {
                internal sealed class ShelfPage_Words : global::NoMercy.Rune.IPageWords
                {
                    public static global::System.Collections.Generic.IReadOnlyList<string> PageWords { get; } = new string[]
                    {
                        "Say \"hi\"",
                    };
                }
            }

            """.ReplaceLineEndings("\n"),
            files["ShelfPage.Words.g.cs"].ReplaceLineEndings("\n")
        );
    }

    [Fact]
    public void Generated_ClassWithoutPageAttribute_WritesNothing() =>
        Assert.Empty(
            RuneCompilation.Generated(
                """public sealed class Plain { public Chip Button() => new("Not a page"); }"""
            )
        );
}
