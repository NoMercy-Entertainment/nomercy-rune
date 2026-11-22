# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""Check that an empty slot can be filled by the server.

Usage: python check_empty_slots.py <folder with answers>

The rule: an empty page must hold slots that server updates and content updates fill when they come in.
Per page answer and per slot answer:
  1. a slot has a key and an address (so it can be asked for and replaced)
  2. a slot has a "changed" rule with a data name (so the server can say: this data changed, load again)
A "pageLoad" or "interval" rule alone does not count: the server cannot reach that slot.
Exit code 1 when a check fails.
"""
import json
import sys
from pathlib import Path


def slots_of(answer):
    if isinstance(answer, dict) and isinstance(answer.get("slots"), list):
        return answer["slots"]
    if isinstance(answer, dict) and "components" in answer and "link" in answer:
        return [answer]
    return []


folder = Path(sys.argv[1])
failures = 0
total = 0
empty = 0
for path in sorted(folder.glob("*.json")):
    if path.name == "openapi.json":
        continue
    for slot in slots_of(json.loads(path.read_text(encoding="utf-8"))):
        total += 1
        link = slot.get("link")
        if not slot.get("key") or not link:
            print(f"FAIL {path.name}: a slot without key or address")
            failures += 1
            continue
        if not slot["components"]:
            empty += 1
        names = [rule.get("data") for rule in slot.get("update") or [] if rule.get("when") == "changed"]
        if not any(names):
            state = "empty" if not slot["components"] else "filled"
            print(f"FAIL {path.name}: slot {link} ({state}) has no \"changed\" rule: the server cannot fill or refresh it")
            failures += 1
print(f"slots: {total}; empty: {empty}; failures: {failures}")
sys.exit(1 if failures else 0)
