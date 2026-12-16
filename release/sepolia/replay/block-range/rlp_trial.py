"""Offline block-import rehearsal. No JSON responses or builder directory needed."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def pieces(data):
    """Split only the top-level lists, for forming deliberately incomplete trials."""
    out = []
    while data:
        code = data[0]
        need(code >= 0xc0, "not a list")
        if code <= 0xf7:
            length = 1 + code - 0xc0
        else:
            size = code - 0xf7
            length = 1 + size + int.from_bytes(data[1:1+size], "big")
        need(0 < length <= len(data), "incomplete record")
        out.append(data[:length])
        data = data[length:]
    return out


def digest(data):
    return hashlib.sha256(data).hexdigest()


def trial(binary, lock, chain, early, late, tip, reference):
    refs = json.loads(reference.read_bytes())["cases"]
    checks, refusals = [], []
    records = pieces(chain)
    need(len(records) == 170, "wrong trial range")
    with tempfile.TemporaryDirectory() as work:
        target = Path(work) / "nodes"

        def run(at, nodes, blocks=chain, query=None, end=tip, refused=None):
            target.write_bytes(nodes)
            cmd = [str(binary), "--rlp", "170", end, str(lock), str(at), str(target)]
            if query:
                cmd.append(query)
            proc = subprocess.run(cmd, cwd=work, env={}, capture_output=True, input=blocks, timeout=90)
            if refused is not None:
                need(proc.returncode == 1 and not proc.stdout and proc.stderr.startswith(b"INCOMPLETE."),
                     "missing refusal " + refused)
                refusals.append(refused)
                return
            need(proc.returncode == 0 and not proc.stderr, "execution failed")
            report = json.loads(proc.stdout)
            need(report["Scope"] == "LOCAL_RLP_CONTRACT_REPLAY" and
                 report["Match"] == (query or "") and
                 all(report[field] is False for field in ("FullWorldState", "AuthorityRecovered", "PublicFinality")),
                 "scope mismatch")
            return report

        for at, nodes, ref in [(97, early, refs[0]), (170, late, refs[1])]:
            first = run(at, nodes)
            state = first["Verified"]
            need(state["height"] == at and state["head"] == ref["tip"] and
                 first["Digest"] == ref["allNamesDigest"], "disagrees with retained full-receipt case")
            order = pieces(nodes)
            for user in ("nightjar", "daybreak"):
                query = run(at, b"".join(reversed(order)), query=user)
                need(query["Verified"] == state and query["Digest"] == first["Digest"], "query changed state")
            checks.append(dict(height=at, transactions=state["transactions"], reverted=state["reverted"],
                               head=state["head"], digest=first["Digest"], nodeBytes=len(nodes),
                               nodes=len(order), nodeSha256=digest(nodes), reopened=sorted(state["names"])))
            run(at, b"".join(order[1:]), refused=str(at) + " missing trie record")
            run(at, nodes + order[0], refused=str(at) + " duplicate proof node")
            run(at, nodes + b"\xc0", refused=str(at) + " unrelated proof node")
            run(at, nodes[:-1], refused=str(at) + " incomplete proof")
            run(at, late if at == 97 else early, refused=str(at) + " other state's nodes")
            run(at, nodes, query="unregistered", refused=str(at) + " name absent")
        run(97, early, chain[:-1], refused="cut after requested height")
        run(97, early, chain+records[0], refused="appended block")
        run(97, early, chain+b"\x00", refused="trailing junk")
        run(97, early, b"".join(records[:99]+records[100:]), refused="missing suffix block")
        mix = records.copy()
        mix[-1], mix[-2] = mix[-2], mix[-1]
        run(97, early, b"".join(mix), refused="reordered suffix")
        run(97, early, records[0]+chain, refused="duplicate deployment")
        # Alter data in a post-exit transaction without changing its header.
        tx = max(range(97,170), key=lambda i:len(records[i]))
        corrupted = bytearray(records[tx])
        corrupted[-12] ^= 1
        run(97, early, b"".join(records[:tx]+[bytes(corrupted)]+records[tx+1:]),
            refused="altered transaction after requested height")
        run(97, early, end=refs[0]["tip"], refused="early end hash at later height")
        run(171, late, refused="read after end")
        run(3, early, refused="read before setup")
        run(97, early, b"", refused="no history")
    return dict(scope="LOCAL_RLP_TRIAL_ONLY", derivedFromRetainedTestHistory=True, trustedEnd=tip,
                archiveSha256=digest(chain), blocks=len(records), blockBytes=len(chain),
                storedReceipts=0, lookupCalls=0, independentlyOperated=False,
                authorityRecovered=False, externalCustodyEstablished=False, fullWorldState=False,
                publicFinality=False, states=checks, refused=refusals)


if __name__ == "__main__":
    if len(sys.argv) != 7:
        raise SystemExit("Use rlp_trial.py READER LOCK BLOCKS EARLY_NODES LATE_NODES END_HASH")
    reader, lock, blocks, early, late = [Path(f).resolve() for f in sys.argv[1:6]]
    print(json.dumps(trial(reader, lock, blocks.read_bytes(), early.read_bytes(), late.read_bytes(),
                           sys.argv[6], Path(__file__).with_name("reference.json")), indent=2))
