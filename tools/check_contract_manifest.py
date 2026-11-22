# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""Every saved answer must fit the contract file that the C# library writes.

Usage: python check_contract_manifest.py <answers folder> [contract file]

The contract file is <answers folder>/nm-contract.manifest.json, or the second argument. For every other answer:
  - a component name must be in the contract
  - every field must be in the contract, with the right type
  - every required field must be there
So the contract file says exactly what is on the wire. A client library made from it can read every answer.
Prints the counts and every failure. Exit code 1 on a failure.
"""
import json
import sys
from pathlib import Path

answers = Path(sys.argv[1])
manifest_file = Path(sys.argv[2]) if len(sys.argv) > 2 else answers / "nm-contract.manifest.json"
manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
components, shapes = manifest["components"], manifest["shapes"]
failures: list[str] = []
checked = {"components": 0, "fields": 0}


def fail(where: str, what: str) -> None:
    failures.append(f"{where}: {what}")


def check_fields(value, fields: dict, where: str) -> None:
    if not isinstance(value, dict):
        fail(where, f"is {type(value).__name__}, not an object")
        return
    for name in value:
        if name not in fields:
            fail(where, f"field '{name}' is not in the contract")
    for name, field in fields.items():
        if name in value:
            checked["fields"] += 1
            check(value[name], field["type"], f"{where}.{name}")
        elif field.get("required"):
            fail(where, f"required field '{name}' is missing")


def check(value, kind: str, where: str) -> None:
    if kind == "any":
        return
    if kind == "string" or kind == "dateTime":
        if not isinstance(value, str):
            fail(where, f"is not a {kind}")
    elif kind == "integer":
        if not isinstance(value, int) or isinstance(value, bool):
            fail(where, "is not an integer")
    elif kind == "number":
        if not isinstance(value, (int, float)) or isinstance(value, bool):
            fail(where, "is not a number")
    elif kind == "boolean":
        if not isinstance(value, bool):
            fail(where, "is not a boolean")
    elif kind == "text":
        plain = isinstance(value, str)
        keyed = isinstance(value, dict) and isinstance(value.get("key"), str) and set(value) <= {"key", "values"}
        if not (plain or keyed):
            fail(where, "is not a text (a string, or { key, values })")
    elif kind == "component":
        if not isinstance(value, dict) or set(value) != {"component", "props"}:
            fail(where, "is not { component, props }")
        elif value["component"] not in components:
            fail(where, f"component '{value['component']}' is not in the contract")
        else:
            checked["components"] += 1
            check_fields(value["props"], components[value["component"]]["fields"], f"{where}<{value['component']}>")
    elif kind.startswith("list<"):
        if not isinstance(value, list):
            fail(where, "is not a list")
        else:
            for index, item in enumerate(value):
                check(item, kind[5:-1], f"{where}[{index}]")
    elif kind.startswith("map<"):
        if not isinstance(value, dict):
            fail(where, "is not a map")
        else:
            for name, item in value.items():
                check(item, kind[4:-1], f"{where}.{name}")
    elif kind in shapes:
        check_fields(value, shapes[kind]["fields"], where)
    else:
        fail(where, f"the contract names a type '{kind}' it does not describe")


def shape_of(answer: dict) -> str | None:
    if "slots" in answer:
        return "PageAnswer"
    if "components" in answer:
        return "NmSlot"
    if "texts" in answer:
        return "NmTranslations"
    if "status" in answer:
        return "WriteAnswer"
    return None


files = [f for f in sorted(answers.glob("*.json")) if not f.name.startswith(("openapi", "nm-contract"))]
for file in files:
    answer = json.loads(file.read_text(encoding="utf-8"))
    shape = shape_of(answer)
    if shape is None:
        fail(file.name, "is none of the 4 answer shapes")
    else:
        check(answer, shape, file.name)

print(
    f"files: {len(files)}; components in the contract: {len(components)}; shapes: {len(shapes)}; "
    f"components checked: {checked['components']}; fields checked: {checked['fields']}; failures: {len(failures)}"
)
for failure in failures[:40]:
    print("FAIL " + failure)
sys.exit(1 if failures else 0)
