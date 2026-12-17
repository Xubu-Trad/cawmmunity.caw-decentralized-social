"""Cross-check the receipt result from the held Python execution outputs.

No RPCs, private keys, transaction bodies, profile selections or post text
on stdout. Only the aggregate commitment leaves this process on success.
"""
import hashlib
import json
import re
import sys


def require(value):
    if not value:
        raise ValueError("comparison failed")


def load(path):
    with open(path, "rb") as f:
        b = f.read(8388609)
    require(0 < len(b) <= 8388608)
    return json.loads(b)


def digest(value, ordered=False):
    encoded = json.dumps(value, separators=(",", ":"), sort_keys=ordered,
                         allow_nan=False, ensure_ascii=True).encode("ascii")
    return hashlib.sha256(encoded).hexdigest()


def check(binding, reference, control):
    require(re.fullmatch("[0-9a-f]{64}", binding))
    require(reference["scope"] == "LOCAL_EELS_CANCUN_REPLAY")
    require(control["scope"] == "LOCAL_TWO_EXECUTION_READERS")
    for k in ("blocksSha256", "nodesSha256"):
        require(reference[k] == control[k])
    snapshots = reference["views"]
    require([s["height"] for s in snapshots] == [7, 13, 17, 19, 20, 25, 97, 98, 99, 169, 170])
    require([{"height": v["height"], "sha256": digest(v)} for v in snapshots] == control["accountViews"])
    require(snapshots[-1]["head"] == control["terminalHash"])
    rows = []
    for v in snapshots:
        profiles = sorted(v["names"].values(), key=lambda p: p["tokenId"])
        rows.append([v["height"], v["head"], v["gas"], v["transactions"],
                     v["reverted"], v["walletTokens"], v["totalCredit"],
                     v["totalStaked"], v["escrow"], v["ownership"], profiles])
    return digest(["caw/receipt-views/1", control["terminalHash"], binding, rows], ordered=True)


if __name__ == "__main__":
    try:
        _, pin, views, prior = sys.argv
        result = check(pin, load(views), load(prior))
    except Exception:
        print("INCOMPLETE. Check the held execution views, binding and comparison.", file=sys.stderr)
        sys.exit(2)
    print(result)
