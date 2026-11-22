# -----------------------------------------------------------------------------
#  Copyright (c) NoMercy Entertainment
#
#  Licensed under the Apache License, Version 2.0. See LICENSE for details.
#
#  SPDX-License-Identifier: Apache-2.0
# -----------------------------------------------------------------------------

"""One command for every check. CI runs this. Run it before every push.

  python tools/check_all.py

1. The library builds alone (no page, no fake data).
2. The reference: a fresh run of every page gives the same answers, byte for byte.
3. The answers follow the rules: ids, empty slots, text keys, action ids, the contract, no typed addresses.
"""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools"
ANSWERS = "reference/answers"

STEPS = [
    ("the library builds alone", ["dotnet", "build", "server/NoMercy.Rune/NoMercy.Rune.csproj",
                                  "-m:1", "-nodeReuse:false", "-p:UseSharedCompilation=false", "--nologo", "-v", "q"]),
    ("the reference answers are the same", [sys.executable, str(TOOLS / "check_reference.py")]),
    ("component ids", [sys.executable, str(TOOLS / "check_component_ids.py"), ANSWERS]),
    ("empty slots", [sys.executable, str(TOOLS / "check_empty_slots.py"), ANSWERS]),
    ("text keys", [sys.executable, str(TOOLS / "check_text_keys.py"), ANSWERS, f"{ANSWERS}/setup.translations.nl.json"]),
    ("action ids", [sys.executable, str(TOOLS / "check_action_ids.py"), ANSWERS]),
    ("the contract", [sys.executable, str(TOOLS / "check_contract_manifest.py"), ANSWERS]),
    ("no typed addresses in the library", [sys.executable, str(TOOLS / "check_no_typed_addresses.py"), "server/NoMercy.Rune"]),
    ("no typed addresses in the pages", [sys.executable, str(TOOLS / "check_no_typed_addresses.py"), "reference/pages"]),
]


def main() -> int:
    failed = []
    for name, command in STEPS:
        done = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
        lines = (done.stdout + done.stderr).strip().splitlines()
        if done.returncode == 0:
            print(f"PASS  {name}: {lines[-1].strip() if lines else ''}")
        else:
            failed.append(name)
            print(f"FAIL  {name}")
            for line in lines[-25:]:
                print(f"      {line}")

    print(f"{len(STEPS) - len(failed)} of {len(STEPS)} checks passed.")
    print("RESULT: PASS" if not failed else "RESULT: FAIL")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
