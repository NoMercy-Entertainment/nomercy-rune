// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Collections.Immutable;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Diagnostics;

namespace NoMercy.Rune.Generators;

/// <summary>RUNE0010: the key of a Text is a constant string, so the word table can hold it.</summary>
[DiagnosticAnalyzer(LanguageNames.CSharp)]
public sealed class TextKeyAnalyzer : DiagnosticAnalyzer
{
    private const string Help =
        "A Text key must be a constant string. Put changing parts in the values: new Text(\"Season {n}\", new { n }).";

    private static readonly DiagnosticDescriptor KeyNotConstant = new(
        id: "RUNE0010",
        title: "A Text key must be a constant string",
        messageFormat: "{0}",
        category: "NoMercy.Rune",
        defaultSeverity: DiagnosticSeverity.Error,
        isEnabledByDefault: true
    );

    public override ImmutableArray<DiagnosticDescriptor> SupportedDiagnostics =>
        ImmutableArray.Create(KeyNotConstant);

    public override void Initialize(AnalysisContext context)
    {
        context.ConfigureGeneratedCodeAnalysis(GeneratedCodeAnalysisFlags.None);
        context.EnableConcurrentExecution();
        context.RegisterOperationAction(
            Check,
            OperationKind.Conversion,
            OperationKind.ObjectCreation
        );
    }

    private static void Check(OperationAnalysisContext context)
    {
        if (TextKeys.KeyOf(context.Operation) is not { } key)
            return;

        foreach (
            IOperation part in TextKeys.Parts(key).Where(part => !TextKeys.IsConstantKey(part))
        )
            context.ReportDiagnostic(
                Diagnostic.Create(KeyNotConstant, part.Syntax.GetLocation(), Help)
            );
    }
}
