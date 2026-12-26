// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Rune.Engine;

/// <summary>The words that travel with an answer, so no client has to know a key before the server uses it.</summary>
internal static class AnswerWords
{
    /// <summary>The texts of these keys. Null: the server has no texts, every key is shown as it is.</summary>
    internal static Translations? Of(IEnumerable<string> keys, IPageTexts? texts, string language)
    {
        if (texts is null)
            return null;

        SortedDictionary<string, string> found = new(StringComparer.Ordinal);
        IEnumerable<KeyValuePair<string, string>> translated = keys.Distinct()
            .SelectMany(key => texts.TextsOf(key, language))
            .Where(word => word.Value != word.Key);

        foreach ((string key, string text) in translated)
            found[key] = text;

        return new() { Language = language, Texts = found };
    }

    /// <summary>The words of what a write tells the user. Null: it tells nothing.</summary>
    internal static Translations? Of(WriteAnswer answer, IPageTexts? texts, string language) =>
        answer.Message switch
        {
            null => null,
            { } message => Of(PageWords.In(message), texts, language),
        };
}
