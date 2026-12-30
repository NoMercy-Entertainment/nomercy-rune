// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import type { Text, Translations } from './wire.ts';

// The words the server sent with its answers: the client needs no word file for a page.
export interface WordTable {
  // The words of one more answer. Another language replaces the table.
  take: (words: Translations | undefined) => void;
  // The text in the user's language, its values filled in. Undefined: the server sent no word for the key.
  say: (text: Text) => string | undefined;
  subscribe: (listener: () => void) => () => void;
}

type Values = Exclude<Text, string>['values'];

const HOLE = /\{(\w+)\}/g;

function filled(phrase: string, values: Values): string {
  return phrase.replace(HOLE, (hole, name: string) =>
    String(values?.[name] ?? hole));
}

// A counted word has a form per count: "products_one", "products_other".
function formsOf(key: string, values: Values, language: string) {
  const count = values?.count;

  if (typeof count !== 'number')
    return [key] as const satisfies readonly string[];

  const form = new Intl.PluralRules(language).select(count);

  return [`${key}_${form}`, `${key}_other`, key] as const satisfies readonly string[];
}

function phraseIn(table: Translations, key: string, values: Values): string | undefined {
  const { language, texts } = table;

  return formsOf(key, values, language)
    .map((form) =>
      Object.hasOwn(texts, form)
        ? texts[form]
        : undefined)
    .find((phrase) => phrase !== undefined);
}

export function createWordTable() {
  let table: Translations | undefined;
  const listeners = new Set<() => void>();

  return {
    take(words) {
      if (words === undefined) return;

      const known = table?.language === words.language
        ? table.texts
        : {};

      table = { language: words.language, texts: { ...known, ...words.texts } };

      for (const listener of [...listeners]) {
        listener();
      }
    },

    say(text) {
      if (typeof text === 'string')
        return text;

      const phrase = table === undefined
        ? undefined
        : phraseIn(table, text.key, text.values);

      return phrase === undefined
        ? undefined
        : filled(phrase, text.values);
    },

    subscribe(listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  } as const satisfies WordTable;
}
