// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using System.Runtime.CompilerServices;
using Newtonsoft.Json;

namespace NoMercy.Components.Engine;

// BEHIND THE SCENES. The contract as one file, made from the C# types of this library.
//
// The C# classes are the source: a field is written once, in Card.cs. This file reads them and writes
// what goes over the wire: every component with its fields, and every shape a field can hold.
// The Kotlin and the TypeScript library are made from that file. Nobody writes a field a second time.
//
//   "NMCard": { "fields": { "title": { "type": "string", "required": true }, "year": { "type": "integer" } } }
//
// A type is one of:
//   string, integer, number, boolean, dateTime, any
//   text        a translated text: a plain string, or { key, values }
//   component   one component: { component, props }
//   list<X>     a list of X
//   map<X>      values of X by name
//   a name      another shape in this file: UiAction, ContentRating

public static class ContractManifest
{
    /// <summary>The whole contract of the library and of the app that uses it, as JSON.</summary>
    public static string Write(params Assembly[] assemblies)
    {
        Dictionary<string, object> shapes = [];
        SortedDictionary<string, object> components = new(StringComparer.Ordinal);

        // Every component class, of the library and of each app or plugin that adds its own.
        foreach (Type type in assemblies.Prepend(typeof(ContractManifest).Assembly).Distinct().SelectMany(assembly => assembly.GetTypes()))
        {
            if (type.IsAbstract || !typeof(IComponent).IsAssignableFrom(type))
                continue;

            string name = (string)type.GetProperty(nameof(Card.Type))!.GetValue(RuntimeHelpers.GetUninitializedObject(type))!;
            components[name] = new { fields = FieldsOf(type, shapes) };
        }

        // The answers themselves: a page, a slot, the answer of a write, the texts.
        foreach (Type answer in new[] { typeof(PageAnswer), typeof(NmSlot), typeof(NmComponent), typeof(WriteAnswer), typeof(NmTranslations) })
            NameOf(answer, shapes);

        return JsonConvert.SerializeObject(
            new { version = 1, components, shapes = new SortedDictionary<string, object>(shapes, StringComparer.Ordinal) },
            Formatting.Indented
        );
    }

    private static readonly NullabilityInfoContext Nullability = new();

    // The fields of one class as they are on the wire: the C# name in camelCase, without what is marked [JsonIgnore].
    private static SortedDictionary<string, object> FieldsOf(Type type, Dictionary<string, object> shapes)
    {
        SortedDictionary<string, object> fields = new(StringComparer.Ordinal);

        foreach (PropertyInfo property in type.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            if (property.GetCustomAttribute<JsonIgnoreAttribute>() is not null || property.GetIndexParameters().Length > 0)
                continue;
            if (property.Name == "EqualityContract")
                continue;

            bool required =
                Nullable.GetUnderlyingType(property.PropertyType) is null
                && Nullability.Create(property).ReadState == NullabilityState.NotNull;

            string wireName = char.ToLowerInvariant(property.Name[0]) + property.Name[1..];
            fields[wireName] = required
                ? new { type = NameOf(property.PropertyType, shapes), required = true }
                : new { type = NameOf(property.PropertyType, shapes) };
        }

        return fields;
    }

    // The name of a type in the contract. A class of our own becomes a shape, written once.
    private static string NameOf(Type type, Dictionary<string, object> shapes)
    {
        type = Nullable.GetUnderlyingType(type) ?? type;

        if (type == typeof(string) || type == typeof(Uri) || type == typeof(Guid))
            return "string";
        if (type == typeof(int) || type == typeof(long))
            return "integer";
        if (type == typeof(double) || type == typeof(float) || type == typeof(decimal))
            return "number";
        if (type == typeof(bool))
            return "boolean";
        if (type == typeof(DateTime))
            return "dateTime";
        if (type == typeof(Text))
            return "text";
        if (type == typeof(NmComponent))
            return "component";
        if (type == typeof(object))
            return "any";
        if (type.IsArray)
            return $"list<{NameOf(type.GetElementType()!, shapes)}>";

        if (type.IsGenericType)
        {
            Type[] arguments = type.GetGenericArguments();
            bool isMap = type.GetGenericTypeDefinition() == typeof(IReadOnlyDictionary<,>);

            return isMap ? $"map<{NameOf(arguments[1], shapes)}>" : $"list<{NameOf(arguments[0], shapes)}>";
        }

        // First the name, then the fields: a shape can hold itself.
        if (!shapes.ContainsKey(type.Name))
        {
            shapes[type.Name] = new { };
            shapes[type.Name] = new { fields = FieldsOf(type, shapes) };
        }

        return type.Name;
    }
}
