# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""Check the component ids in saved page answers.

Usage: python check_component_ids.py <folder with answers> [<second run of the same answers>]

Per answer file:
  1. every component ({"component": ..., "props": {...}}) has an id
  2. no id is used twice
  3. every id starts with the address of the slot it is in
With a second folder: every file is byte for byte the same (the ids do not change between runs).
Exit code 1 when a check fails.
"""
import json
import sys
from pathlib import Path


def components(node, slot_link, found):
    if isinstance(node, dict):
        if isinstance(node.get("link"), str) and "components" in node and "key" in node:
            slot_link = node["link"]
        if "component" in node and isinstance(node.get("props"), dict):
            found.append((node["component"], node["props"].get("id"), slot_link))
        for value in node.values():
            components(value, slot_link, found)
    elif isinstance(node, list):
        for value in node:
            components(value, slot_link, found)


folder = Path(sys.argv[1])
second = Path(sys.argv[2]) if len(sys.argv) > 2 else None
failures = 0
total = 0
files = sorted(path for path in folder.glob("*.json") if path.name != "openapi.json")
for path in files:
    found = []
    components(json.loads(path.read_text(encoding="utf-8")), None, found)
    total += len(found)
    seen = set()
    for name, identity, slot_link in found:
        if not identity:
            print(f"FAIL {path.name}: {name} has no id")
            failures += 1
        elif identity in seen:
            print(f"FAIL {path.name}: id used twice: {identity}")
            failures += 1
        elif slot_link is None or not identity.startswith(slot_link + "#"):
            print(f"FAIL {path.name}: id {identity} does not start with its slot address {slot_link}")
            failures += 1
        seen.add(identity or "")
    if second is not None and path.read_bytes() != (second / path.name).read_bytes():
        print(f"FAIL {path.name}: differs between the two runs")
        failures += 1
print(f"files: {len(files)}; components: {total}; failures: {failures}" + ("; two runs compared" if second else ""))
sys.exit(1 if failures else 0)
