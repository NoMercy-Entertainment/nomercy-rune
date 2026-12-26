// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Collections.Immutable;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.Operations;

namespace NoMercy.Rune.Generators;

/// <summary>Finds every word a page can show: from its own code, and from the code it calls in the same compilation.</summary>
internal sealed class WordCollector(Compilation compilation, CancellationToken cancel)
{
    private const string WordsAttribute = "NoMercy.Rune.WordsAttribute";
    private const string PageAttribute = "NoMercy.Rune.PageAttribute";
    private const string PageTitle = "Title";
    private const string PackageKeyParameter = "key";

    private readonly HashSet<string> _keys = new(StringComparer.Ordinal);
    private readonly HashSet<ISymbol> _seen = new(SymbolEqualityComparer.Default);
    private readonly HashSet<ISymbol> _typesSeen = new(SymbolEqualityComparer.Default);
    private readonly Queue<ISymbol> _work = new();
    private readonly Dictionary<IParameterSymbol, bool> _keyParameters = new(
        SymbolEqualityComparer.Default
    );

    internal static ImmutableArray<string> WordsOf(
        INamedTypeSymbol page,
        Compilation compilation,
        CancellationToken cancel
    )
    {
        WordCollector collector = new(compilation, cancel);
        collector.Visit(page);

        return collector._keys.OrderBy(key => key, StringComparer.Ordinal).ToImmutableArray();
    }

    private void Visit(INamedTypeSymbol page)
    {
        for (
            INamedTypeSymbol? type = page;
            type is { DeclaringSyntaxReferences.Length: > 0 };
            type = type.BaseType
        )
        {
            AddWordsOfType(type);
            foreach (IMethodSymbol method in type.GetMembers().OfType<IMethodSymbol>())
                AddWordsOfMethod(method);
            Queue(type);
        }

        while (_work.Count > 0)
            ReadCode(_work.Dequeue());
    }

    private void Queue(ISymbol symbol)
    {
        if (symbol.DeclaringSyntaxReferences.Length > 0 && _seen.Add(symbol.OriginalDefinition))
            _work.Enqueue(symbol.OriginalDefinition);
    }

    private void ReadCode(ISymbol symbol)
    {
        foreach (IOperation operation in OperationsOf(symbol))
            ReadOperation(operation);
    }

    private IEnumerable<IOperation> OperationsOf(ISymbol symbol)
    {
        foreach (SyntaxReference reference in symbol.DeclaringSyntaxReferences)
        {
            SyntaxNode node = reference.GetSyntax(cancel);
            SemanticModel model = compilation.GetSemanticModel(node.SyntaxTree);

            // The operation of a class with a primary constructor is only its call to the base: read its members.
            IEnumerable<IOperation> roots = symbol switch
            {
                ITypeSymbol => RootsInside(model, node),
                _ => RootsOf(model, node),
            };

            foreach (IOperation root in roots)
            foreach (IOperation operation in root.DescendantsAndSelf())
                yield return operation;
        }
    }

    // A [ConstantExpected] string parameter that the method uses as a key, itself or through another forwarder.
    private bool IsKeyParameter(IParameterSymbol parameter)
    {
        if (
            !TextKeys.IsConstantExpected(parameter)
            || parameter.Type.SpecialType != SpecialType.System_String
        )
            return false;
        if (_keyParameters.TryGetValue(parameter, out bool known))
            return known;

        _keyParameters[parameter] = false; // a forwarding cycle ends here
        bool isKey = parameter.ContainingSymbol switch
        {
            // A package has no code to read here: its methods name the parameter "key".
            { DeclaringSyntaxReferences.Length: 0 } => parameter.Name == PackageKeyParameter,
            IMethodSymbol method => OperationsOf(method)
                .Any(operation => UsesAsKey(operation, parameter)),
            _ => false,
        };

        return _keyParameters[parameter] = isKey;
    }

    private bool UsesAsKey(IOperation operation, IParameterSymbol parameter)
    {
        if (
            TextKeys.KeyOf(operation) is { } key
            && TextKeys.Parts(key).Any(part => IsReferenceTo(part, parameter))
        )
            return true;

        return ArgumentsOf(operation)
            .Any(argument =>
                IsReferenceTo(argument.Value, parameter)
                && argument.Parameter is { } target
                && IsKeyParameter(target.OriginalDefinition)
            );
    }

    private static bool IsReferenceTo(IOperation operation, IParameterSymbol parameter) =>
        operation is IParameterReferenceOperation reference
        && SymbolEqualityComparer.Default.Equals(reference.Parameter, parameter);

    private static IEnumerable<IArgumentOperation> ArgumentsOf(IOperation operation) =>
        operation switch
        {
            IInvocationOperation call => call.Arguments,
            IObjectCreationOperation creation => creation.Arguments,
            _ => Enumerable.Empty<IArgumentOperation>(),
        };

    // The literal at the call site is the key, so it goes in the table: Fwd("Hello").
    private void AddForwardedLiterals(IOperation operation)
    {
        foreach (
            IArgumentOperation argument in ArgumentsOf(operation)
                .Where(argument =>
                    argument.Value.ConstantValue is { HasValue: true, Value: string }
                    && argument.Parameter is { } parameter
                    && IsKeyParameter(parameter.OriginalDefinition)
                )
        )
            _keys.Add((string)argument.Value.ConstantValue.Value!);
    }

    // Where a part of the code has no operation of its own, its parts may.
    private IEnumerable<IOperation> RootsOf(SemanticModel model, SyntaxNode node)
    {
        cancel.ThrowIfCancellationRequested();
        if (model.GetOperation(node, cancel) is { } operation)
            return [operation];

        return RootsInside(model, node);
    }

    private IEnumerable<IOperation> RootsInside(SemanticModel model, SyntaxNode node) =>
        node.ChildNodes().SelectMany(child => RootsOf(model, child));

    private void ReadOperation(IOperation operation)
    {
        if (TextKeys.KeyOf(operation) is { } key)
        {
            foreach (IOperation part in TextKeys.Parts(key).Where(TextKeys.IsConstantKey))
                _keys.Add((string)part.ConstantValue.Value!);
        }

        AddForwardedLiterals(operation);

        switch (operation)
        {
            case IInvocationOperation call:
                AddWordsOfMethod(call.TargetMethod);
                Queue(call.TargetMethod);
                break;
            case IObjectCreationOperation creation:
                AddWordsOfType(creation.Type);
                if (creation.Constructor is not null)
                    Queue(creation.Constructor);
                break;
            // A maker passed by name: rows.Select(Card).
            case IMethodReferenceOperation maker:
                AddWordsOfMethod(maker.Method);
                Queue(maker.Method);
                break;
            case IMemberReferenceOperation member:
                Queue(member.Member);
                break;
        }
    }

    private void AddWordsOfMethod(IMethodSymbol method)
    {
        AddWordsOf(method.GetAttributes());
        AddWordsOfType(method.ReturnType);
    }

    // The type a slot gives: Task<List<Row>> -> Row, with its base classes. A type of another assembly counts too.
    private void AddWordsOfType(ITypeSymbol? type)
    {
        if (type is null || !_typesSeen.Add(type))
            return;

        if (type is IArrayTypeSymbol array)
            AddWordsOfType(array.ElementType);

        if (type is INamedTypeSymbol named)
        {
            foreach (ITypeSymbol argument in named.TypeArguments)
                AddWordsOfType(argument);
            AddWordsOfType(named.BaseType);
        }

        AddWordsOf(type.GetAttributes());
    }

    private void AddWordsOf(ImmutableArray<AttributeData> attributes)
    {
        foreach (AttributeData attribute in attributes.Where(IsWords))
        foreach (TypedConstant argument in attribute.ConstructorArguments)
        foreach (
            TypedConstant key in argument.Kind == TypedConstantKind.Array
                ? argument.Values
                : ImmutableArray.Create(argument)
        )
        {
            if (key.Value is string text)
                _keys.Add(text);
        }

        _keys.UnionWith(attributes.Where(IsPage).SelectMany(TitlesOf));
    }

    private static bool IsWords(AttributeData attribute) =>
        attribute.AttributeClass?.ToDisplayString() == WordsAttribute;

    private static bool IsPage(AttributeData attribute) =>
        attribute.AttributeClass?.ToDisplayString() == PageAttribute;

    private static IEnumerable<string> TitlesOf(AttributeData page) =>
        page
            .NamedArguments.Where(argument => argument.Key == PageTitle)
            .Select(argument => argument.Value.Value)
            .OfType<string>();
}
