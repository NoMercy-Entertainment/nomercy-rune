# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""The reference pages: prove that a change left every answer the same.

The reference is: the pages in reference/pages/ + the answers in reference/answers/ + reference/reference.lock.tsv.
This script builds the dev server, asks every page again, and compares each answer byte for byte.

  python check_reference.py            compare a fresh run with the reference (exit 1 on a difference)
  python check_reference.py --freeze   accept the fresh run as the new reference (only for a wanted
                                       change of behaviour; a syntax change never needs it)
"""

import argparse
import hashlib
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ANSWERS = ROOT / "reference" / "answers"
LOCK = ROOT / "reference" / "reference.lock.tsv"
HARNESS = ROOT / "apps" / "server"
PROGRAM = HARNESS / "bin/Debug/net10.0/Rune.DevServer.dll"
HEADER = "file\tstatus\tmethod\tpath\tclient\tsha256"

# "200 GET /api/v1/home  [screen=tv; input=dpad] -> home.tv.json (23607 chars)"
REQUEST_LINE = re.compile(r"^(\d{3}) (\S+) (\S+?)(?:  \[(.*)\])? -> (\S+) \(")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(command: list[str]) -> str:
    done = subprocess.run(command, cwd=HARNESS, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if done.returncode != 0:
        print(done.stdout[-3000:])
        print(done.stderr[-3000:])
        sys.exit(f"FAIL: {' '.join(command[:3])} stopped with exit code {done.returncode}")
    return done.stdout


def fresh_run(folder: Path) -> dict[str, tuple[str, str, str, str, str]]:
    """Builds the harness, asks every page, and returns one row per answer file."""
    run(["dotnet", "build", "Rune.DevServer.csproj", "-m:1", "-nodeReuse:false",
         "-p:UseSharedCompilation=false", "--nologo", "-v", "q"])
    log = run(["dotnet", str(PROGRAM), str(folder)])

    requests: dict[str, tuple[str, str, str, str]] = {}
    for line in log.splitlines():
        match = REQUEST_LINE.match(line)
        if match and "/" not in match.group(5):  # a file in a sub folder is a dev server probe, not a reference answer
            status, method, path, client, file = match.groups()
            requests[file] = (status, method, path, client or "")

    rows = {}
    for answer in sorted(folder.glob("*.json")):
        status, method, path, client = requests.get(answer.name, ("-", "-", "-", ""))
        rows[answer.name] = (status, method, path, client, sha256(answer))
    return rows


def read_lock() -> dict[str, tuple[str, str, str, str, str]]:
    if not LOCK.exists():
        sys.exit(f"FAIL: no reference yet ({LOCK}). Run with --freeze once.")
    lines = LOCK.read_text(encoding="utf-8").splitlines()
    return {cells[0]: tuple(cells[1:6]) for cells in (line.split("\t") for line in lines[1:] if line)}


def first_difference(old: Path, new: Path) -> str:
    old_lines = old.read_text(encoding="utf-8").splitlines()
    new_lines = new.read_text(encoding="utf-8").splitlines()
    for number, (before, after) in enumerate(zip(old_lines, new_lines), start=1):
        if before != after:
            return f"line {number}: was {before.strip()[:90]!r}, is {after.strip()[:90]!r}"
    return f"line count: was {len(old_lines)}, is {len(new_lines)}"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--freeze", action="store_true")
    arguments = parser.parse_args()

    folder = Path(tempfile.mkdtemp(prefix="nm-reference-"))
    try:
        rows = fresh_run(folder)

        if arguments.freeze:
            for name in rows:
                shutil.copyfile(folder / name, ANSWERS / name)
            for stale in sorted(set(path.name for path in ANSWERS.glob("*.json")) - set(rows)):
                print(f"NOT IN THE RUN (left in place, look at it): reference/answers/{stale}")
            lock = [HEADER] + ["\t".join((name, *row)) for name, row in rows.items()]
            LOCK.write_text("\n".join(lock) + "\n", encoding="utf-8", newline="\n")
            print(f"FROZEN: {len(rows)} answers -> {LOCK}")
            return 0

        reference = read_lock()
        problems = []
        different = set()

        for name, locked in reference.items():
            saved = ANSWERS / name
            before = len(problems)
            if not saved.exists():
                problems.append(f"REFERENCE FILE GONE   {name}")
            elif sha256(saved) != locked[4]:
                problems.append(f"REFERENCE EDITED      {name}: reference/answers/{name} is not the frozen file")
            if name not in rows:
                problems.append(f"ANSWER GONE           {name}: {locked[1]} {locked[2]} gave no file")
            elif rows[name][:4] != locked[:4]:
                problems.append(f"REQUEST CHANGED       {name}: was {locked[:4]}, is {rows[name][:4]}")
            elif rows[name][4] != locked[4]:
                where = first_difference(saved, folder / name) if saved.exists() else "no saved file to compare"
                problems.append(f"ANSWER CHANGED        {name}: {where}")
            if len(problems) > before:
                different.add(name)

        for name in rows:
            if name not in reference:
                problems.append(f"NEW ANSWER            {name}: not in the reference")

        same = len(reference) - len(different)
        for problem in problems:
            print(problem)
        print(f"{same} of {len(reference)} reference answers are the same, byte for byte.")
        print("RESULT: PASS" if not problems else "RESULT: FAIL")
        return 0 if not problems else 1
    finally:
        shutil.rmtree(folder, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
