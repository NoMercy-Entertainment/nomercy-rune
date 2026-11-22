# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""Every text key the server sends must be in the translation table it sends.

Usage: python check_text_keys.py <answers folder> <translations json>

A text on the wire is { "key": ..., "values": {...} }. For each one:
  - the key must be in the table of the translations file
  - every {word} in the key must have a value, and every value must have a {word}
  - the translated text must use the same {words} as the key
Prints the counts and every failure. Exit code 1 on a failure.
"""
import json
import re
import sys
from pathlib import Path

answers, table_file = Path(sys.argv[1]), Path(sys.argv[2])
table = json.loads(table_file.read_text(encoding="utf-8"))["texts"]
WORD = re.compile(r"\{(\w+)\}")
found: dict[str, set[str]] = {}
failures: list[str] = []


def walk(node, file: str) -> None:
    if isinstance(node, dict):
        if isinstance(node.get("key"), str) and set(node) <= {"key", "values"}:
            key, values = node["key"], node.get("values") or {}
            found.setdefault(key, set()).add(file)
            words = set(WORD.findall(key))
            if words != set(values):
                failures.append(f"{file}: '{key}' has words {sorted(words)} and values {sorted(values)}")
        for value in node.values():
            walk(value, file)
    elif isinstance(node, list):
        for value in node:
            walk(value, file)


files = [f for f in sorted(answers.glob("*.json")) if not f.name.startswith(("openapi", "setup.translations"))]
for file in files:
    walk(json.loads(file.read_text(encoding="utf-8")), file.name)

for key in sorted(found):
    if key not in table:
        failures.append(f"'{key}' is sent in {sorted(found[key])[0]} and is not in the table")
    elif set(WORD.findall(table[key])) != set(WORD.findall(key)):
        failures.append(f"'{key}' and its translation '{table[key]}' do not use the same words")

unused = sorted(set(table) - set(found))
print(f"files: {len(files)}; keys sent: {len(found)}; keys in the table: {len(table)}; not sent by any answer: {len(unused)}; failures: {len(failures)}")
for failure in failures:
    print("FAIL " + failure)
sys.exit(1 if failures else 0)
