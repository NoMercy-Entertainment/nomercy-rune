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
