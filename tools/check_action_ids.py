# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""The test id of a button is the id of its component, "@", and the id of the action:

    /home/continue#NMCarousel/NMCard:tv/37136@play

Nobody types it and it is not a field: every client makes it the same way. That only works when,
inside one component, every button and every menu item has its own action id.

Usage: python check_action_ids.py <answers folder>
Prints the counts and every failure. Exit code 1 on a failure.
"""
import json
import sys
from pathlib import Path

answers = Path(sys.argv[1])
components = buttons = 0
failures: list[str] = []
seen_everywhere: dict[str, set[str]] = {}


def walk(node, file: str) -> None:
    global components, buttons
    if isinstance(node, dict):
        props = node.get("props") if "component" in node else None
        if isinstance(props, dict):
            actions = (props.get("actions") or []) + (props.get("menu") or [])
            if actions:
                components += 1
            ids: set[str] = set()
            for action in actions:
                buttons += 1
                action_id = action.get("id")
                if not action_id:
                    failures.append(f"{file}: a button of {props.get('id')} has no action id")
                elif action_id in ids:
                    failures.append(f"{file}: {props.get('id')} has the action id '{action_id}' twice")
                else:
                    ids.add(action_id)
                    test_id = f"{props.get('id')}@{action_id}"
                    if file in seen_everywhere.setdefault(test_id, set()):
                        failures.append(f"{file}: the test id {test_id} is there twice")
                    seen_everywhere[test_id].add(file)
        for value in node.values():
            walk(value, file)
    elif isinstance(node, list):
        for value in node:
            walk(value, file)


files = [f for f in sorted(answers.glob("*.json")) if not f.name.startswith(("openapi", "setup.translations"))]
for file in files:
    walk(json.loads(file.read_text(encoding="utf-8")), file.name)

print(f"files: {len(files)}; components with buttons: {components}; buttons: {buttons}; test ids: {len(seen_everywhere)}; failures: {len(failures)}")
for failure in failures:
    print("FAIL " + failure)
sys.exit(1 if failures else 0)
