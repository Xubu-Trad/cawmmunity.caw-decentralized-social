"""Standalone history comparison for the pinned Sepolia example. Python 3.10+.
No network, signature verification, identity assertion or trust in file labels.
"""
from hashlib import sha256
from pathlib import Path
import json
import re
import sys


def require(condition):
    if not condition:
        raise ValueError("inconsistent public headers")


def fields(pairs):
    require(len(dict(pairs)) == len(pairs))
    return dict(pairs)


def number(value):
    require(isinstance(value, str) and re.fullmatch("0|[1-9][0-9]{0,19}", value))
    return int(value).to_bytes(8, byteorder="little") + bytes(24)


def word(value):
    require(isinstance(value, str) and re.fullmatch("0x[0-9a-f]{64}", value))
    result = bytes.fromhex(value[2:])
    require(any(result))
    return result


def root(h):
    # SSZ BeaconBlockHeader is a five-field container padded to eight chunks.
    require(type(h) is dict and set(h) == {
        "slot", "proposer_index", "parent_root", "state_root", "body_root"
    })
    level = [number(h["slot"]), number(h["proposer_index"]),
             word(h["parent_root"]), word(h["state_root"]), word(h["body_root"]),
             bytes(32), bytes(32), bytes(32)]
    while len(level) > 1:
        level = [sha256(a + b).digest() for a, b in zip(level[::2], level[1::2])]
    return "0x" + level[0].hex()


def check(evidence, anchors):
    require(type(evidence) is dict and set(evidence) == {"schema", "network", "headers"})
    require(evidence["schema"] == "caw/sepolia/beacon-lineage/1")
    require(type(evidence["network"]) is int and evidence["network"] == 11155111)
    rows = evidence["headers"]
    require(type(rows) is list and 2 <= len(rows) <= 193)
    slots = sorted(anchors)
    require(len(slots) == 3 and slots[-1] - slots[0] <= 192)
    # Walk forward, using each earlier root as the next expected parent.
    seen = {}
    previous = None
    for entry in reversed(rows):
        value = root(entry)
        slot = int(entry["slot"])
        require(slots[0] <= slot <= slots[-1])
        if previous is not None:
            require(previous < slot and entry["parent_root"] == seen[previous])
        seen[slot] = value
        previous = slot
    for slot, expected in anchors.items():
        require(seen.get(slot) == expected)
    gaps = sorted(set(range(slots[0], slots[-1]+1)) - set(seen))
    return {"headers": len(rows), "links": len(rows)-1, "skippedSlots": gaps}


def main():
    require(len(sys.argv) == 1)
    data = Path(__file__).resolve().parent / "renewal"
    def load(name):
        with (data / name).open("rb") as source:
            raw = source.read(131073)
        require(0 < len(raw) <= 131072)
        return json.loads(raw.decode("utf-8"), object_pairs_hook=fields)

    header = load("header.json")["body"]["data"]
    first = load("short.json")["tip"]["data"]["finalized_header"]["beacon"]
    later = load("later.json")["tip"]["data"]["finalized_header"]["beacon"]
    anchors = {11839616: "0x87b96892ed0fbdbdc988a45c6cff86dbf6d297765faeac65931e81e34a107be7",
               11839680: "0xc7b30e779efdf8c76386d00a5d1046591305b070fd0d627d902443b8f25aedc5",
               11839712: "0x7efe545ea38c4c3830aa49c5fc15e5cd52341ca6cc4b83005de09956b65a35fc"}
    require(header["root"] == anchors[11839616])
    for h, slot in zip([header["header"]["message"], first, later], sorted(anchors)):
        require(root(h) == anchors[slot] and int(h["slot"]) == slot)

    evidence = load("parents.json")
    result = check(evidence, anchors)
    rows = evidence["headers"]
    refusals = 0
    for i in range(len(rows)):
        try:
            check({**evidence, "headers": rows[:i]+rows[i+1:]}, anchors)
        except ValueError:
            refusals += 1
    require(refusals == len(rows))
    print(json.dumps({"scope": "PINNED_HISTORICAL_HEADERS_ONLY", **result,
                      "singleHeaderOmissionsRejected": refusals,
                      "signaturesChecked": False, "independentOriginProved": False,
                      "current": False}, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, TypeError, ValueError, KeyError, IndexError, OverflowError, RecursionError):
        sys.exit("INCOMPLETE. Check the pinned example and every header.")
