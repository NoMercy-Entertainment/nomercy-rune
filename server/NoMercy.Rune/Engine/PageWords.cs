// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Collections;
using System.Reflection;

namespace NoMercy.Rune.Engine;

/// <summary>Finds the words of a page, so no page lists them by hand.</summary>
internal static class PageWords
{
    // Deep enough for a page of rows of cards with actions; a stop for a graph that points back at itself.
    private const int Deepest = 12;

    /// <summary>The word table the generator wrote for a page. Null: the page has none (built against an older Rune).</summary>
    internal static IReadOnlyList<string>? Declared(Type page)
    {
        PageWordTableAttribute? entry = page
            .Assembly.GetCustomAttributes<PageWordTableAttribute>()
            .FirstOrDefault(each => each.Page == page.FullName);

        return entry?.Table.GetProperty(nameof(IPageWords.PageWords))?.GetValue(null) as IReadOnlyList<string>;
    }

    /// <summary>The component a slot gives: Task&lt;IEnumerable&lt;Row&gt;&gt; -> Row. Null: it is not one type.</summary>
    internal static Type? ComponentOf(Type returned)
    {
        Type type = Nullable.GetUnderlyingType(returned) ?? returned;

        if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(Task<>))
            return ComponentOf(type.GetGenericArguments()[0]);
        if (type != typeof(string) && type.GetInterfaces().Append(type).FirstOrDefault(IsList) is { } list)
            return ComponentOf(list.GetGenericArguments()[0]);

        if (typeof(IComponent).IsAssignableFrom(type) && !type.IsAbstract)
            return type;

        return null;
    }

    private static bool IsList(Type type) => type.IsGenericType && type.GetGenericTypeDefinition() == typeof(IEnumerable<>);

    /// <summary>The [Words] of a component class: the words it can show in any state.</summary>
    internal static IEnumerable<string> OfType(Type? component) =>
        component?.GetCustomAttributes<WordsAttribute>().SelectMany(words => words.Keys) ?? [];

    /// <summary>Every text to translate in a built component, and the [Words] of each component in it.</summary>
    internal static IEnumerable<string> In(object? built)
    {
        List<string> keys = [];
        Walk(value: built, keys: keys, seen: new(ReferenceEqualityComparer.Instance), depth: 0);

        return keys;
    }

    private static void Walk(object? value, List<string> keys, HashSet<object> seen, int depth)
    {
        if (value is null || depth > Deepest)
            return;

        if (value is Text text)
        {
            if (text.Translate)
                keys.Add(text.Key);
            return;
        }

        Type type = value.GetType();
        if (value is string || type.IsPrimitive || type.IsEnum || IsPlainValue(type) || !seen.Add(value))
            return;

        if (value is IComponent)
            keys.AddRange(OfType(type));

        // A dictionary: its values can hold a text, its keys are names.
        if (value is IEnumerable many)
        {
            foreach (object? one in many)
                Walk(value: one switch { DictionaryEntry entry => entry.Value, _ => one }, keys: keys, seen: seen, depth: depth + 1);
            return;
        }

        foreach (PropertyInfo property in type.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            if (property.GetIndexParameters().Length > 0 || !property.CanRead)
                continue;

            object? held;
            try
            {
                held = property.GetValue(value);
            }
            catch (Exception)
            {
                // A property that cannot be read here holds no word we can send.
                continue;
            }

            Walk(value: held, keys: keys, seen: seen, depth: depth + 1);
        }
    }

    // Values the walk does not open: they hold no Text, and some (a Type, a Uri) are large graphs.
    private static bool IsPlainValue(Type type) =>
        type == typeof(decimal)
        || type == typeof(DateTime)
        || type == typeof(DateTimeOffset)
        || type == typeof(TimeSpan)
        || type == typeof(Guid)
        || type == typeof(Uri)
        || typeof(Type).IsAssignableFrom(type)
        || typeof(MemberInfo).IsAssignableFrom(type)
        || typeof(Delegate).IsAssignableFrom(type)
        || type.Namespace?.StartsWith("Newtonsoft.Json.Linq", StringComparison.Ordinal) == true;
}
