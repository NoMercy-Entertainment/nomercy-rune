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

    private readonly HashSet<string> _keys = new(StringComparer.Ordinal);
    private readonly HashSet<ISymbol> _seen = new(SymbolEqualityComparer.Default);
    private readonly HashSet<ISymbol> _typesSeen = new(SymbolEqualityComparer.Default);
    private readonly Queue<ISymbol> _work = new();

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
        foreach (SyntaxReference reference in symbol.DeclaringSyntaxReferences)
        {
            SyntaxNode node = reference.GetSyntax(cancel);
            SemanticModel model = compilation.GetSemanticModel(node.SyntaxTree);

            foreach (IOperation root in RootsOf(model, node))
            foreach (IOperation operation in root.DescendantsAndSelf())
                ReadOperation(operation);
        }
    }

    // A method or a class has an operation or not; where it has none, its parts may.
    private IEnumerable<IOperation> RootsOf(SemanticModel model, SyntaxNode node)
    {
        cancel.ThrowIfCancellationRequested();
        if (model.GetOperation(node, cancel) is { } operation)
            return [operation];

        return node.ChildNodes().SelectMany(child => RootsOf(model, child));
    }

    private void ReadOperation(IOperation operation)
    {
        if (TextKeys.KeyOf(operation) is { } key)
        {
            foreach (IOperation part in TextKeys.Parts(key).Where(TextKeys.IsConstantKey))
                _keys.Add((string)part.ConstantValue.Value!);
        }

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
            case IPropertyReferenceOperation property:
                Queue(property.Property);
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
    }

    private static bool IsWords(AttributeData attribute) =>
        attribute.AttributeClass?.ToDisplayString() == WordsAttribute;
}
