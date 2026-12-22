// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Newtonsoft.Json.Serialization;

namespace NoMercy.Rune.Engine;

// BEHIND THE SCENES. The contract as one file, made from the C# types of this library.
//
// The C# classes are the source: a field is written once, in its component class. This file reads them and writes
// what goes over the wire: every component with its fields, and every shape a field can hold.
// The Kotlin and the TypeScript library are made from that file. Nobody writes a field a second time.
//
//   "Tile": { "fields": { "title": { "type": "string", "required": true }, "year": { "type": "integer" } } }
//
// A type is one of:
//   string, integer, number, boolean, dateTime, any
//   text        a translated text: a plain string, or { key, values }
//   component   one component: { component, props }
//   list<X>     a list of X
//   map<X>      values of X by name
//   a name      another shape in this file: UiAction, ContentRating
//
// A field that holds components can have "accepts": the wire names of the components it takes (from [Accepts]).

/// <summary>Writes the contract of every component and shape as JSON, for the Kotlin and TypeScript libraries.</summary>
public static class ContractManifest
{
    /// <summary>The whole contract of the library and of the app that uses it, as JSON.</summary>
    public static string Write(params Assembly[] assemblies)
    {
        Dictionary<string, object> shapes = [];
        SortedDictionary<string, object> components = new(StringComparer.Ordinal);

        // Every component class, of the library and of each app or plugin that adds its own.
        foreach (
            Type type in assemblies
                .Prepend(typeof(ContractManifest).Assembly)
                .Distinct()
                .SelectMany(assembly => assembly.GetTypes())
        )
        {
            if (type.IsAbstract || !typeof(IComponent).IsAssignableFrom(type))
                continue;

            components[AcceptsAttribute.WireNameOf(type)] = new { fields = FieldsOf(type, shapes) };
        }

        // The answers themselves: a page, a slot, the answer of a write, the texts.
        foreach (
            Type answer in new[]
            {
                typeof(PageAnswer),
                typeof(PageSlot),
                typeof(ComponentData),
                typeof(WriteAnswer),
                typeof(Problem),
                typeof(Translations),
            }
        )
            NameOf(answer, shapes);

        // What every component can have, named once: the shapes, the triggers and the roles.
        object @base = new
        {
            props = new SortedDictionary<string, string>(StringComparer.Ordinal)
            {
                ["on"] = $"map<{NameOf(typeof(ActionData), shapes)}>",
                ["a11y"] = NameOf(typeof(Accessibility), shapes),
                ["focus"] = NameOf(typeof(FocusRule), shapes),
                ["field"] = NameOf(typeof(FieldRule), shapes),
            },
            shapes = new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["Accessibility"] = new { fields = FieldsOf(typeof(Accessibility), shapes) },
                ["FocusRule"] = new { fields = FieldsOf(typeof(FocusRule), shapes) },
                ["FieldRule"] = new { fields = FieldsOf(typeof(FieldRule), shapes) },
            },
            triggers = TextsOf(typeof(Triggers)),
            roles = TextsOf(typeof(Roles)),
            fieldTypes = TextsOf(typeof(FieldTypes)),
        };

        // A text is one string or { key, values } on the wire (TextConverter), so its shape is written by hand.
        shapes["Text"] = new
        {
            fields = new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["key"] = new { type = "string", required = true },
                ["values"] = new { type = "any" },
            },
        };

        // One component on the wire, as ComponentData writes it.
        object envelope = new
        {
            fields = new SortedDictionary<string, object>(StringComparer.Ordinal)
            {
                ["component"] = new { type = "string", required = true },
                ["props"] = new { type = "map<any>", required = true },
            },
        };

        return JsonConvert.SerializeObject(
            new
            {
                version = 1,
                engineShapes = EngineShapes(shapes),
                envelope,
                @base,
                components,
                shapes = new SortedDictionary<string, object>(shapes, StringComparer.Ordinal),
            },
            Formatting.Indented
        );
    }

    // The shapes of this library: the ones whose type is declared in this assembly. A client keeps no list of its own.
    private static List<string> EngineShapes(Dictionary<string, object> shapes)
    {
        HashSet<string> declared = typeof(ContractManifest)
            .Assembly.GetTypes()
            .Select(type => type.Name)
            .ToHashSet();

        return [.. shapes.Keys.Where(declared.Contains).Order(StringComparer.Ordinal)];
    }

    // The texts of a static class: every const, and every method that makes one from a word: "key:<name>".
    private static List<string> TextsOf(Type holder)
    {
        List<string> texts = [];

        foreach (
            FieldInfo constant in holder
                .GetFields(BindingFlags.Public | BindingFlags.Static)
                .Where(field => field.IsLiteral)
        )
            texts.Add((string)constant.GetRawConstantValue()!);

        foreach (
            MethodInfo method in holder.GetMethods(
                BindingFlags.Public | BindingFlags.Static | BindingFlags.DeclaredOnly
            )
        )
        {
            if (
                method.GetParameters() is [{ ParameterType: var kind } word]
                && kind == typeof(string)
                && method.ReturnType == typeof(string)
            )
                texts.Add((string)method.Invoke(obj: null, parameters: [$"<{word.Name}>"])!);
        }

        return texts;
    }

    private static readonly NullabilityInfoContext Nullability = new();

    // The fields of one class as they are on the wire: the C# name in camelCase, without what is marked [JsonIgnore].
    private static SortedDictionary<string, object> FieldsOf(
        Type type,
        Dictionary<string, object> shapes
    )
    {
        SortedDictionary<string, object> fields = new(StringComparer.Ordinal);

        // The serializer's own resolver decides which members are written and under which name.
        Dictionary<string, JsonProperty> written = [];
        if (
            RuneJson.Settings.ContractResolver!.ResolveContract(type) is JsonObjectContract contract
        )
            foreach (JsonProperty member in contract.Properties.Where(member => !member.Ignored))
                written.TryAdd(member.UnderlyingName!, member);

        foreach (
            PropertyInfo property in type.GetProperties(BindingFlags.Public | BindingFlags.Instance)
        )
        {
            if (
                property.GetIndexParameters().Length > 0
                || !written.TryGetValue(property.Name, out JsonProperty? member)
            )
                continue;
            if (property.Name == "EqualityContract")
                continue;

            bool required =
                Nullable.GetUnderlyingType(property.PropertyType) is null
                && Nullability.Create(property).ReadState == NullabilityState.NotNull;

            string wireName = member.PropertyName!;
            Dictionary<string, object> field = new()
            {
                ["type"] = NameOf(property.PropertyType, shapes),
            };
            if (required)
                field["required"] = true;
            if (property.GetCustomAttribute<AcceptsAttribute>() is { } accepts)
                field["accepts"] = accepts.WireNames;
            fields[wireName] = field;
        }

        return fields;
    }

    // What each member of an enum is on the wire: written by the serializer itself, so a converter is followed.
    private static List<JToken> EnumValuesOf(Type enumType)
    {
        JsonSerializer serializer = JsonSerializer.Create(RuneJson.Settings);

        return
        [
            .. Enum.GetValues(enumType)
                .Cast<object>()
                .Select(value => JToken.FromObject(value, serializer)),
        ];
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
        if (type == typeof(ComponentData))
            return "component";
        if (type == typeof(object))
            return "any";
        if (type.IsArray)
            return $"list<{NameOf(type.GetElementType()!, shapes)}>";
        if (type.IsEnum)
        {
            shapes[type.Name] = new { values = EnumValuesOf(type) };
            return type.Name;
        }

        if (type.IsGenericType)
        {
            Type[] arguments = type.GetGenericArguments();
            bool isMap = type.GetGenericTypeDefinition() == typeof(IReadOnlyDictionary<,>);

            return isMap switch
            {
                true => $"map<{NameOf(arguments[1], shapes)}>",
                false => $"list<{NameOf(arguments[0], shapes)}>",
            };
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
