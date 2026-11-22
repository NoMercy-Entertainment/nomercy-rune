# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""No address is typed in example 3. An address is written once, in a route label:
[Page("...")], [Route("...")], [Slot("...")], [HttpGet("...")] and the other verb labels.
Everything else asks that place: PageLink.Of<T>(), ApiLink.To<T>(), ApiLink.Call<T>(), LinkTo<T>().

Usage: python check_no_typed_addresses.py <example folder>

A line fails when it holds a text that starts with "/" followed by a letter or "{", outside a route label
and outside a comment. A picture path of test data ("/logo-...", "/poster-...") is allowed by its file ending.
Prints the counts and every failure. Exit code 1 on a failure.
"""
import re
import sys
from pathlib import Path

root = Path(sys.argv[1])
ADDRESS = re.compile(r'\$?"/[A-Za-z{][^"]*"')
LABEL = re.compile(r"\[(?:[A-Za-z]+,\s*)*(?:Page|Route|Slot|Http[A-Za-z]+)\(")
PICTURE = re.compile(r"\.(?:png|jpg|svg|webp)\"$")
# The one place that knows the prefix every route has.
ALLOWED = {("PageEngine.cs", '"/api/v{version:apiVersion}"')}

files = [f for f in sorted(root.rglob("*.cs")) if "obj" not in f.parts and "bin" not in f.parts]
labels = 0
failures: list[str] = []

for file in files:
    for number, line in enumerate(file.read_text(encoding="utf-8").splitlines(), 1):
        code = line.split("//")[0] if line.lstrip().startswith("//") or " // " in line else line
        if LABEL.search(code):
            labels += 1
            continue
        for text in ADDRESS.findall(code):
            if PICTURE.search(text) or (file.name, text) in ALLOWED:
                continue
            failures.append(f"{file.relative_to(root)}:{number}: {text}")

print(f"files: {len(files)}; route labels: {labels}; typed addresses: {len(failures)}")
for failure in failures:
    print("FAIL " + failure)
sys.exit(1 if failures else 0)
