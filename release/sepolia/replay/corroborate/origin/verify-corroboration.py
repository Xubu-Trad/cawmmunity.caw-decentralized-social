"""Second reader for the two overlapping, strictly pinned Sepolia paths."""
from pathlib import Path
import json
import runpy
import sys

base = Path(__file__).resolve().parent
api = runpy.run_path(str(base / "verify-parents.py"))
require, root, check = [api[x] for x in ("require", "root", "check")]


def load(name):
    with (base / "corroboration" / (name + ".json")).open("rb") as stream:
        raw = stream.read(131073)
    require(0 < len(raw) <= 131072)
    return json.loads(raw.decode("utf-8"), object_pairs_hook=api["fields"])


def main():
    require(len(sys.argv) == 1)
    anchors = {11840288: "0xa1ccb8b99e73b26f7b5b7dfa69373cf65bc69a782dd76ced18a73d8239552754",
               11840352: "0xe5bca815c5c6568383fee78f220564949b58d7b323f40540026f5c277d06b004",
               11840384: "0x64272bad7a53d0f4c8389cd60d1b95e52341de9f1fe4ca8b888b4f648bff5305"}
    header = load("header")["body"]["data"]
    require(header["root"] == anchors[11840288])
    heads = [header["header"]["message"]] + [
        load(k)["tip"]["data"]["finalized_header"]["beacon"] for k in ("short", "later")]
    for h, slot in zip(heads, sorted(anchors)):
        require(root(h) == anchors[slot] and int(h["slot"]) == slot)
    proof, prefix = load("extended"), load("parents")
    result = check(proof, anchors)
    rows = proof["headers"]
    i = next(n for n, v in enumerate(rows) if v == heads[1])
    require({**proof, "headers": rows[i:]} == prefix)
    refusals = 0
    for i in range(len(rows)):
        try:
            check({**proof, "headers": rows[:i]+rows[i+1:]}, anchors)
        except ValueError:
            refusals += 1
    require(refusals == len(rows))
    print(json.dumps({"scope": "PINNED_HISTORICAL_HEADERS_ONLY", **result,
                      "earlierHeadersMatched": len(prefix["headers"]),
                      "singleHeaderOmissionsRejected": refusals,
                      "signaturesChecked": False, "independentOriginProved": False,
                      "current": False}, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, TypeError, ValueError, KeyError, StopIteration,
            IndexError, OverflowError, RecursionError):
        sys.exit("INCOMPLETE. Check both histories and all three roots.")
