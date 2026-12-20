// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Operations;

namespace NoMercy.Rune.Generators;

/// <summary>Where a Text gets its key in code. The generator and the analyzer read it the same way.</summary>
internal static class TextKeys
{
    internal static bool IsText(ITypeSymbol? type) =>
        type
            is {
                Name: "Text",
                ContainingNamespace: { Name: "Rune", ContainingNamespace.Name: "NoMercy" }
            };

    /// <summary>The expression a Text takes its key from: "Home" converted to Text, or the first argument of new Text(...).</summary>
    internal static IOperation? KeyOf(IOperation operation)
    {
        if (
            operation is IConversionOperation { Conversion.IsUserDefined: true } conversion
            && IsText(conversion.Type)
        )
            return conversion.Operand.Type?.SpecialType == SpecialType.System_String
                ? conversion.Operand
                : null;

        if (
            operation is IObjectCreationOperation creation
            && IsText(creation.Type)
            && !IsUntranslated(creation)
        )
            return ArgumentOf(creation, "Key")?.Value;

        return null;
    }

    /// <summary>The parts of a key that choose between values: a condition gives two keys. A part with no choice stands alone.</summary>
    internal static IEnumerable<IOperation> Parts(IOperation key)
    {
        if (key.ConstantValue.HasValue)
            return [key];

        return key switch
        {
            IParenthesizedOperation wrapped => Parts(wrapped.Operand),
            IConditionalOperation choice => Parts(choice.WhenTrue)
                .Concat(choice.WhenFalse is null ? [] : Parts(choice.WhenFalse)),
            ICoalesceOperation coalesce => Parts(coalesce.Value).Concat(Parts(coalesce.WhenNull)),
            ISwitchExpressionOperation arms => arms.Arms.SelectMany(arm => Parts(arm.Value)),
            _ => [key],
        };
    }

    internal static bool IsConstantKey(IOperation part) =>
        part.ConstantValue is { HasValue: true, Value: string } || IsConstantExpected(part);

    // A [ConstantExpected] parameter makes every caller pass a constant, so forwarding it is safe.
    private static bool IsConstantExpected(IOperation part) =>
        part is IParameterReferenceOperation reference
        && reference
            .Parameter.GetAttributes()
            .Any(attribute =>
                attribute.AttributeClass
                    is {
                        Name: "ConstantExpectedAttribute",
                        ContainingNamespace:
                        { Name: "CodeAnalysis", ContainingNamespace: { Name: "Diagnostics" } }
                    }
            );

    private static bool IsUntranslated(IObjectCreationOperation creation) =>
        ArgumentOf(creation, "Translate")?.Value.ConstantValue is { HasValue: true, Value: false };

    private static IArgumentOperation? ArgumentOf(
        IObjectCreationOperation creation,
        string parameter
    ) =>
        creation.Arguments.FirstOrDefault(argument =>
            !argument.IsImplicit && argument.Parameter?.Name == parameter
        );
}
