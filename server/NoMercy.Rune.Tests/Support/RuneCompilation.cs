// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Collections.Immutable;
using System.Reflection;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.Diagnostics;
using NoMercy.Rune.Engine;
using NoMercy.Rune.Generators;

namespace NoMercy.Rune.Tests.Support;

/// <summary>Compiles a page written in a test, with or without the generator, as a host app or a plugin does.</summary>
internal static class RuneCompilation
{
    // A plain component and the usings every test page needs.
    private const string Preamble = """
        using System.Collections.Generic;
        using System.Threading.Tasks;
        using NoMercy.Rune;

        public sealed class Chip(Text title) : Component<Chip>
        {
            public override string Type => "Chip";
            public Text Title => title;
        }

        [Words("Chip default")]
        public sealed class LabeledChip(Text title) : Component<LabeledChip>
        {
            public override string Type => "LabeledChip";
            public Text Title => title;
        }

        """;

    private static readonly ImmutableArray<MetadataReference> References =
    [
        .. ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")!)
            .Split(Path.PathSeparator)
            .Select(path => (MetadataReference)MetadataReference.CreateFromFile(path)),
    ];

    private static int _counter;

    public static CSharpCompilation Of(string source) =>
        CSharpCompilation.Create(
            $"RuneTest{Interlocked.Increment(ref _counter)}",
            [CSharpSyntaxTree.ParseText(Preamble + source)],
            References,
            new(
                OutputKind.DynamicallyLinkedLibrary,
                nullableContextOptions: NullableContextOptions.Enable
            )
        );

    /// <summary>The files the generator writes for this source, by hint name.</summary>
    public static IReadOnlyDictionary<string, string> Generated(string source) =>
        CSharpGeneratorDriver
            .Create(new PageWordsGenerator())
            .RunGenerators(Of(source))
            .GetRunResult()
            .Results.Single()
            .GeneratedSources.ToDictionary(
                file => file.HintName,
                file => file.SourceText.ToString()
            );

    /// <summary>The assembly of this source, loaded. With the generator: the way a host app is built.</summary>
    public static Assembly Load(string source, bool withGenerator)
    {
        Compilation compilation = Of(source);
        if (withGenerator)
            CSharpGeneratorDriver
                .Create(new PageWordsGenerator())
                .RunGeneratorsAndUpdateCompilation(compilation, out compilation, out _);

        using MemoryStream stream = new();
        Microsoft.CodeAnalysis.Emit.EmitResult emitted = compilation.Emit(stream);
        Assert.True(emitted.Success, string.Join(Environment.NewLine, emitted.Diagnostics));

        return Assembly.Load(stream.ToArray());
    }

    /// <summary>The words of a page in this source, as the engine reads them from the loaded assembly. Null: no table.</summary>
    public static IReadOnlyList<string>? WordsOf(string source, string page) =>
        PageWords.Declared(Load(source, withGenerator: true).GetType(page, throwOnError: true)!);

    /// <summary>What the key analyzer reports for this source.</summary>
    public static async Task<ImmutableArray<Diagnostic>> AnalyzerReports(string source) =>
        await Of(source)
            .WithAnalyzers(ImmutableArray.Create<DiagnosticAnalyzer>(new TextKeyAnalyzer()))
            .GetAnalyzerDiagnosticsAsync();
}
