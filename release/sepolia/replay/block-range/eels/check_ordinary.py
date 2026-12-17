"""Offline checks using one complete retained local trial. Writes only aggregate results."""
from copy import deepcopy
import json
from pathlib import Path
import runpy
import sys

reader = runpy.run_path(str(Path(__file__).with_name("ordinary.py")))
need = reader["need"]
missing = reader["Missing"]
digest = reader["digest"]


def run(argv):
    lock_file, n, tip, *paths = argv
    height = int(n)
    need(height == 170, "retained trial length")
    lock = reader["read_file"](lock_file, 1 << 20)
    rows = list(reader["read_parts"](paths))
    blocks = {int(b["number"], 16): b for b in rows if "number" in b}
    proofs = [p for p in rows if "accountProof" in p]
    need(len(proofs) == 4 and len(rows) == height + 4 and set(blocks) == set(range(1, height + 1)),
         "one complete history without duplicates")

    def recover(items, end=tip):
        return reader["reconstruct"](items, lock, height, end)

    def refused(items, expected, end=tip):
        try:
            recover(items, end)
        except missing as exc:
            need((exc.kind, exc.position) == expected, "different first gap")
        else:
            raise ValueError("unexpected success")

    # Independent of the natural ordering of the part files.
    ref = recover(reversed(rows))
    plan = reader["reconstruct"](blocks.values(), lock, height, tip, plan=True)
    need(len(plan["targets"]) == 4 and plan["slots"] == [], "plan")
    wrong = "0x" + ("%064x" % (int(tip, 16) ^ 1))
    refused(rows, ("block", height), wrong)
    for i in (1, 78, height):
        rest = [r for r in rows if r is not blocks[i]]
        refused(rest, ("block", i))
        changed = dict(blocks[i], stateRoot=wrong)
        refused([changed, *rest], ("block", i))
        need(recover([changed, *rest, blocks[i]]) == ref, "repair history")

    j = next(i for i in sorted(blocks) if blocks[i]["transactions"])
    bad = deepcopy(blocks[j])
    tx = bad["transactions"][0]
    tx["from"] = "0x" + ("%040x" % (int(tx["from"], 16) ^ 1))
    refused([bad, *(r for r in rows if r is not blocks[j])], ("block", j))
    need(recover([bad, *rows]) == ref, "sender must be checked")

    for i, address in enumerate(plan["targets"], 1):
        proof = next(p for p in proofs if p["address"].lower() == address)
        rest = [r for r in rows if r is not proof]
        refused(rest, ("account proof", i))
        fake = dict(proof, nonce=hex(int(proof["nonce"], 16) + 1))
        refused([fake, *rest], ("account proof", i))
        broken = dict(proof, accountProof=["0xc181"])
        refused([broken, *rest], ("account proof", i))
        need(recover([fake, broken, *rest, proof]) == ref, "repair proof")
    return dict(scope="LOCAL_INPUT_CONTROLS_ONLY", blocksSha256=digest(ref[0]), nodesSha256=digest(ref[1]),
                wrongTipRefused=1, missingBlocksRefused=3, alteredBlocksRefused=3, falseOriginRefused=1,
                missingAccountProofsRefused=4, falseNonceRefused=4, malformedPathsRefused=4,
                replacementBlockTests=4, replacementProofTests=4, replayed=False,
                separateCustodyEstablished=False)


if __name__ == "__main__":
    try:
        result = run(sys.argv[1:])
    except Exception:
        sys.exit("INCOMPLETE. Check the retained trial, address paths, lock and tip.")
    print(json.dumps(result, indent=2))
