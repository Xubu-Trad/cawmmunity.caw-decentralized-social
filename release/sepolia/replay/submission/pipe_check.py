"""Use EELS's own state and gas inputs before reading the two-carrier result."""
from pathlib import Path
import json
import sys

from wallet_observe import rebuild, check


def expected(archive):
    data = rebuild(archive)
    trials = data["Trials"]
    if len(trials) != 56:
        raise ValueError("require fourteen packets at four times")
    out = []
    for i in range(0, len(trials), 4):
        early, late, deadline, after = trials[i:i + 4]
        if not (early["At"] < late["At"] and late["At"] + 1 == deadline["At"] == after["At"] - 1
                and all(v["Attempt"] == early["Attempt"] for v in (late, deadline, after))):
            raise ValueError("independent wallet trial order")
        for first in ("node", "go"):
            for failure in ("refuse", "silent", "empty", "lost"):
                two = failure == "lost"
                out.append(dict(First=first, Failure=failure, Copies=2 if two else 1,
                                Trial=early if two else late))
    return out


def pairs(items):
    if len(dict(items)) != len(items):
        raise ValueError("duplicate key")
    return dict(items)


def main(archive, report):
    reference = expected(archive)
    path = Path(report)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 262144:
        raise ValueError("regular local report")
    with path.open("rb") as f:
        data = f.read(262145)
    lines = [row[5:] for row in data.splitlines() if row.startswith(b"PIPE ")]
    if len(data) > 262144 or len(lines) != 1 or len(reference) != 112:
        raise ValueError("one complete trial")
    supplied = json.loads(lines[0], object_pairs_hook=pairs)
    check(reference, supplied)
    print("Matched 112 ordered cases against 14 local EELS wallet trials. Original opening still unresolved.")


if __name__ == "__main__":
    main(*sys.argv[1:])
