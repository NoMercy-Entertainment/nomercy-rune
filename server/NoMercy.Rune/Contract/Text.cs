// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Newtonsoft.Json;

namespace NoMercy.Rune;

// THE CONTRACT for text the user reads.
//
// On the wire a text is one of two things:
//   "Garden lamp"                                         data: shown as it is
//   { "key": "New in {category}", "values": { ... } }      the client translates and fills it
//
// The English text is the key. The values are raw. The client formats them in its language.

/// <summary>A text the user reads: a translation key with its values, or data shown as it is.</summary>
/// <param name="Key">The English text, which is also the translation key. It must be a constant.</param>
/// <param name="Values">The raw values for the placeholders of the key.</param> <param name="Translate">False for data shown as it is.</param>
[JsonConverter(typeof(TextConverter))]
public sealed record Text(string Key, object? Values = null, bool Translate = true)
{
    /// <summary>A translation key in code: Text title = "Home";</summary>
    public static implicit operator Text(string key) => new(key);
}

/// <summary>Makes a Text that is data, not a translation key.</summary>
public static class Words
{
    /// <summary>Text that is data (a brand name, a book title). It is shown as it is.</summary>
    public static Text Verbatim(string text) => new(text, Translate: false);
}

internal sealed class TextConverter : JsonConverter<Text>
{
    public override void WriteJson(JsonWriter writer, Text? text, JsonSerializer serializer)
    {
        if (text is null)
        {
            writer.WriteNull();
            return;
        }

        if (!text.Translate)
        {
            writer.WriteValue(text.Key);
            return;
        }

        writer.WriteStartObject();
        writer.WritePropertyName("key");
        writer.WriteValue(text.Key);
        if (text.Values is not null)
        {
            // The names of the values are written as they are: they must match the words in the key.
            writer.WritePropertyName("values");
            Newtonsoft.Json.Linq.JToken.FromObject(text.Values).WriteTo(writer);
        }
        writer.WriteEndObject();
    }

    public override Text ReadJson(
        JsonReader reader,
        Type type,
        Text? existing,
        bool hasExisting,
        JsonSerializer serializer
    ) => throw new NotSupportedException("The server only writes a Text.");
}
