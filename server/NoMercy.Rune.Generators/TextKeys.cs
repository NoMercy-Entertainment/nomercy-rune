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

    /// <summary>The part is a constant string here: its value is known, so the word table can hold it.</summary>
    internal static bool IsConstantKey(IOperation part) =>
        part.ConstantValue is { HasValue: true, Value: string };

    /// <summary>The analyzer lets the part through: a constant, or an unchanged [ConstantExpected] parameter.</summary>
    internal static bool IsAllowedKey(IOperation part) =>
        IsConstantKey(part) || IsForwardedParameter(part);

    // Every caller passes a constant (CA1857), so forwarding the parameter is safe while nothing changed it.
    internal static bool IsForwardedParameter(IOperation part) =>
        part is IParameterReferenceOperation reference
        && IsConstantExpected(reference.Parameter)
        && !IsChanged(reference);

    internal static bool IsConstantExpected(IParameterSymbol parameter) =>
        parameter
            .GetAttributes()
            .Any(attribute =>
                attribute.AttributeClass
                    is {
                        Name: "ConstantExpectedAttribute",
                        ContainingNamespace:
                        { Name: "CodeAnalysis", ContainingNamespace: { Name: "Diagnostics" } }
                    }
            );

    // Is the parameter assigned, passed by ref or out, or deconstructed into anywhere in its method?
    private static bool IsChanged(IParameterReferenceOperation reference)
    {
        IOperation root = reference;
        while (root.Parent is { } parent)
            root = parent;

        return root.DescendantsAndSelf()
            .OfType<IParameterReferenceOperation>()
            .Where(each =>
                SymbolEqualityComparer.Default.Equals(each.Parameter, reference.Parameter)
            )
            .Any(IsTarget);
    }

    private static bool IsTarget(IParameterReferenceOperation use)
    {
        IOperation current = use;
        while (current.Parent is ITupleOperation tuple)
            current = tuple;

        return current.Parent switch
        {
            IAssignmentOperation assignment => assignment.Target == current,
            IIncrementOrDecrementOperation => true,
            IArgumentOperation { Parameter.RefKind: RefKind.Ref or RefKind.Out } => true,
            _ => false,
        };
    }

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
