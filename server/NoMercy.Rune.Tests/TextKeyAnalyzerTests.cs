// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.CodeAnalysis;
using NoMercy.Rune.Tests.Support;

namespace NoMercy.Rune.Tests;

public sealed class TextKeyAnalyzerTests
{
    private const string Message =
        "A Text key must be a constant string. Put changing parts in the values: new Text(\"Season {n}\", new { n }).";

    private static Task<System.Collections.Immutable.ImmutableArray<Diagnostic>> ReportsOf(
        string expression
    ) =>
        RuneCompilation.AnalyzerReports(
            $$"""
            public static class Shelf
            {
                private const string Fixed = "Fixed key";
                public static Text Make(int n, string name, bool on)
                {
                    Text result = {{expression}};
                    return result;
                }
            }
            """
        );

    [Theory]
    [InlineData("$\"Season {n}\"")]
    [InlineData("name")]
    [InlineData("\"Season \" + n")]
    [InlineData("on ? name : \"Other\"")]
    [InlineData("new Text($\"Season {n}\")")]
    [InlineData("new Text(name)")]
    [InlineData("new Text(name, new { n })")]
    public async Task Key_NotAConstant_IsReportedAsRune0010(string expression)
    {
        System.Collections.Immutable.ImmutableArray<Diagnostic> reports = await ReportsOf(
            expression
        );

        Diagnostic report = Assert.Single(reports);
        Assert.Equal("RUNE0010", report.Id);
        Assert.Equal(DiagnosticSeverity.Error, report.Severity);
        Assert.Equal(Message, report.GetMessage());
    }

    [Theory]
    [InlineData("\"Plain key\"")]
    [InlineData("Fixed")]
    [InlineData("\"Season \" + \"one\"")]
    [InlineData("on ? \"Yes\" : \"No\"")]
    [InlineData("new Text(\"Season {n}\", new { n })")]
    [InlineData("new Text(Fixed)")]
    [InlineData("Words.Verbatim(name)")]
    [InlineData("Words.Verbatim($\"Season {n}\")")]
    [InlineData("new Text(name, Translate: false)")]
    public async Task Key_ConstantOrVerbatim_IsNotReported(string expression) =>
        Assert.Empty(await ReportsOf(expression));

    [Fact]
    public async Task Key_ForwardedFromAConstantExpectedParameter_IsNotReported() =>
        Assert.Empty(
            await RuneCompilation.AnalyzerReports(
                """
                public static class Shelf
                {
                    public static Text Make([System.Diagnostics.CodeAnalysis.ConstantExpected] string key) => new Text(key);
                    public static Text Convert([System.Diagnostics.CodeAnalysis.ConstantExpected] string key) => key;
                    public static Text Pick([System.Diagnostics.CodeAnalysis.ConstantExpected] string key, bool on) => on ? key : "Other";
                }
                """
            )
        );

    [Theory]
    [InlineData("key = other; return new Text(key);")]
    [InlineData("key += \"x\"; return new Text(key);")]
    [InlineData("Take(ref key); return new Text(key);")]
    [InlineData("Give(out key); return new Text(key);")]
    [InlineData("(key, _) = (other, 1); return new Text(key);")]
    [InlineData(
        "System.Func<Text> make = () => { key = other; return new Text(key); }; return make();"
    )]
    public async Task Key_FromAConstantExpectedParameterThatWasChanged_IsReported(string body)
    {
        System.Collections.Immutable.ImmutableArray<Diagnostic> reports =
            await RuneCompilation.AnalyzerReports(
                $$"""
                public static class Shelf
                {
                    private static void Take(ref string s) { }
                    private static void Give(out string s) { s = ""; }
                    public static Text Make([System.Diagnostics.CodeAnalysis.ConstantExpected] string key, string other)
                    {
                        {{body}}
                    }
                }
                """
            );

        Assert.Equal("RUNE0010", Assert.Single(reports).Id);
    }

    [Fact]
    public async Task Key_FromAParameterWithoutConstantExpected_IsStillReported()
    {
        System.Collections.Immutable.ImmutableArray<Diagnostic> reports =
            await RuneCompilation.AnalyzerReports(
                """
                public static class Shelf
                {
                    public static Text Make(string key) => new Text(key);
                }
                """
            );

        Assert.Equal("RUNE0010", Assert.Single(reports).Id);
    }

    [Fact]
    public async Task Key_PassedToAParameterOfTypeText_IsReportedAtTheCall()
    {
        System.Collections.Immutable.ImmutableArray<Diagnostic> reports =
            await RuneCompilation.AnalyzerReports(
                """
                public static class Shelf
                {
                    public static Chip Make(string name) => new Chip(name);
                }
                """
            );

        Diagnostic report = Assert.Single(reports);
        Assert.Equal("RUNE0010", report.Id);
        Assert.Equal(
            "name",
            report.Location.SourceTree!.GetText().ToString(report.Location.SourceSpan)
        );
    }
}
