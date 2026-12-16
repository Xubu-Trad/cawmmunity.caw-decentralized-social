"""Two independent, offline readers. Emit counts and comparisons only."""
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile

STOPS = [7, 13, 17, 19, 20, 25, 97, 98, 99, 169]
CODE = Path(__file__).resolve().with_name("independent.py")
BOOT = ("import sys,runpy;sys.path.insert(0,sys.argv.pop(1));"
        "sys.argv.pop(0);runpy.run_path(sys.argv[0],run_name='__main__')")


def need(test, reason):
    if not test:
        raise ValueError(reason)


def fingerprint(raw):
    return hashlib.sha256(raw).hexdigest()


def normalized(view):
    return fingerprint(json.dumps(view, sort_keys=True, separators=(",", ":")).encode())


def snapshot(path, limit):
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as f:
        before = os.fstat(f.fileno())
        need(stat.S_ISREG(before.st_mode) and 0 < before.st_size <= limit, "input file")
        data = f.read(limit + 1)
        after = os.fstat(f.fileno())
        need(before.st_size == len(data) == after.st_size and before.st_mtime_ns == after.st_mtime_ns,
             "input changed")
        return data


def match(view, result, accounts):
    candidate = dict(result)
    need(candidate.pop("contractsMatched") == accounts, "number of proved accounts")
    candidate["canonicalRoots"] = candidate.pop("gethStorageRoots")
    need(candidate.keys() == view.keys(), "unexpected field set")
    for k in candidate:
        need(candidate[k] == view[k], f"different {k} at {view['height']}")
    need(normalized(candidate) == normalized(view), "normalized digest")
    return normalized(view)


def check_process(argv, folder, payload=None, refusal=False):
    child = subprocess.run([str(x) for x in argv], input=payload or b"", capture_output=True, cwd=folder,
                           env={"HOME": str(folder), "LC_ALL": "C", "LANG": "C",
                                "GOMEMLIMIT": "96MiB", "GOMAXPROCS": "1", "GOGC": "45"}, timeout=900)
    engine = "EELS" if "-I" in argv else "Geth"
    if refusal:
        need(child.returncode == 1 and not child.stdout and child.stderr.startswith(b"INCOMPLETE."),
             f"{engine} failed to refuse input cleanly (exit {child.returncode})")
        return
    need(child.returncode == 0 and not child.stderr and 0 < len(child.stdout) <= 4 * 1024 * 1024,
         f"{engine} failed (exit {child.returncode}, error bytes {len(child.stderr)})")
    return json.loads(child.stdout)


def examine(reader, source, checker, lock, block_file, proof_file, pin, private):
    """No earlier proof, archive endpoint, name, or report is passed to either reader."""
    chain = snapshot(block_file, 16 << 20)
    nodes = snapshot(proof_file, 2 << 20)
    program = snapshot(lock, 1 << 20)
    need(fingerprint(program) == "5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38",
         "unknown program lock")
    work = Path(private)
    programfile = work / "program.json"
    stream = work / "blocks.rlp"
    store = work / "end.nodes"
    stream.write_bytes(chain)
    store.write_bytes(nodes)
    programfile.write_bytes(program)

    def eels(heights, external=pin, name=None, refusal=False):
        args = [reader, "-I", "-B", "-c", BOOT, source, CODE, stream, store, programfile,
                170, external, heights]
        if name is not None:
            args.append(name)
        return check_process(args, work, refusal=refusal)

    trial = eels(",".join(map(str, STOPS)))
    need(trial["scope"] == "LOCAL_EELS_CANCUN_REPLAY" and not trial["worldStateProved"]
         and not trial["publicFinality"] and not trial["sourceCustodyProved"]
         and not trial["signingAuthorityRecovered"] and not trial["signingEnabled"]
         and trial["terminalAccountsProved"] == 4 and trial["earlierAccountsProved"] == 0
         and trial["requestedName"] is None and trial["blocksSha256"] == fingerprint(chain)
         and trial["nodesSha256"] == fingerprint(nodes), "scope or input mismatch")
    views = trial["views"]
    need([v["height"] for v in views] == STOPS + [170], "coverage")
    rows, final = [], views[-1]
    need(final["head"] == pin, "tip changed")
    for view in views[:-1]:
        height = view["height"]
        result = check_process([checker, "--checks", "--rewind", 170, pin, programfile, height, store],
                               work, payload=chain)
        earlier = result["Earlier"]
        need(result["Scope"] == "LOCAL_TIP_PROOFS_AND_REPLAY_DERIVED_HISTORY"
             and earlier["Scope"] == "REPLAY_DERIVED_EARLIER_VIEW_ONLY" and earlier["At"] == height
             and not earlier["EarlierAccountProof"] and not earlier["WorldStateProved"]
             and not result["AuthorityRecovered"] and not result["PublicFinality"]
             and not result["FullWorldState"], "Geth replay scope")
        rows.append(dict(height=height, sha256=match(view, earlier["Derived"], 0)))
        last = match(final, result["Verified"], 4)
    rows.append(dict(height=170, sha256=last))
    h = {r["height"]: r for r in views}
    need(h[19]["names"]["nightjar"]["owner"] != h[20]["names"]["nightjar"]["owner"]
         and h[19]["names"]["nightjar"]["Epoch"] == "1"
         and h[20]["names"]["nightjar"]["Epoch"] == "2", "handoff missing")
    for r in (h[19], h[20]):
        need(r["totalStaked"] == h[19]["totalStaked"] and r["totalCredit"] == h[19]["totalCredit"],
             "transfer changed custody")
    for field in ("Credit", "Stake", "Direct", "Rewards", "Pending", "posts"):
        need(h[19]["names"]["nightjar"][field] == h[20]["names"]["nightjar"][field],
             "ownership transfer changed " + field)
    stopped = []
    def refused(label, **kwargs):
        eels(refusal=True, **{"heights": "97", **kwargs})
        stopped.append(label)

    refused("unrelated anchor", external=pin[:-1] + ("1" if pin[-1] == "0" else "0"))
    refused("later unavailable name", heights="7", name="daybreak")
    refused("duplicate historical point", heights="19,19")
    refused("nonhistorical point", heights="170")
    refused("before first name", heights="5")
    refused("invalid name", name="UpperCase")
    stream.write_bytes(chain[:-1])
    refused("truncated end")
    stream.write_bytes(chain + chain)
    refused("duplicate range")
    stream.write_bytes(bytes([chain[0] ^ 1]) + chain[1:])
    refused("first block changed")
    stream.write_bytes(chain)
    store.write_bytes(nodes[:-1])
    refused("truncated proof")
    store.write_bytes(nodes + b"\xc0")
    refused("unused node")
    store.write_bytes(nodes + nodes)
    refused("repeated proof node")
    store.write_bytes(nodes[:-1] + bytes([nodes[-1] ^ 1]))
    refused("changed trie leaf")
    store.write_bytes(nodes)
    programfile.write_bytes(program + b" ")
    refused("unapproved program")
    return dict(scope="LOCAL_TWO_EXECUTION_READERS", engines=["EELS Cancun", "Geth"],
                terminalHash=pin, blocksSha256=fingerprint(chain), nodesSha256=fingerprint(nodes),
                receipts=final["transactions"], reverted=final["reverted"], gas=final["gas"],
                contractsMatched=4, earlierProofsUsed=0, accountViews=rows,
                registered=len(final["names"]), posts=sum(len(n["posts"] or []) for n in final["names"].values()),
                creditAt97=h[97]["totalCredit"], stakedAt97=h[97]["totalStaked"], escrowAt97=h[97]["escrow"],
                endEscrow=final["escrow"], endWalletTokens=final["walletTokens"],
                transferBlock=20, epochs=[1, 2], transferValuesUnchanged=True, refusedByEels=stopped,
                independentCustody=False, fullWorldState=False, productionAuthority=False, publicActivation=False)


if __name__ == "__main__":
    if len(sys.argv) != 6 or sys.flags.optimize:
        sys.exit("Use compare.py GETH_READER LOCK BLOCKS NODES TIP")
    try:
        python = os.path.abspath(os.environ["CAW_EELS_PYTHON"])
        package = Path(os.environ["CAW_EELS_SOURCE"]).resolve(strict=True)
        checker, lock, blocks, nodes = (Path(x).absolute() for x in sys.argv[1:5])
        with tempfile.TemporaryDirectory(prefix="caw-proof-") as directory:
            result = examine(python, package, checker, lock, blocks, nodes, sys.argv[5], directory)
    except ValueError as error:
        sys.exit("INCOMPLETE. " + str(error)[:105])
    except Exception:
        sys.exit("INCOMPLETE. Check the installed readers, archive files and policy.")
    print(json.dumps(result, indent=2))
