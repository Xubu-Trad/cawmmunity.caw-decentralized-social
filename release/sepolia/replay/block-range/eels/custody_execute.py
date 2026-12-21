"""Offline EELS holder for the 170-block local exercise.

No receipts, intermediate state files, selected name, expected economic
values or peer result enter execution. Print nothing until the complete
transaction and terminal account checks pass. All output stays private.
"""
from hashlib import sha256
import json
from pathlib import Path
import re
import runpy
import sys

here = Path(__file__).resolve().parent
lib = runpy.run_path(str(here / "ordinary.py"))
engine = lib["engine"]
compare = runpy.run_path(str(here / "replay_slots.py"))["comparison"]
need = lib["need"]
read = lib["read_file"]
END = 170
TYPES = ("canonical", "retained-zero")


def h(row):
    return sha256(json.dumps(row, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()


def nonce(value):
    return isinstance(value, str) and bool(re.fullmatch("[0-9a-f]{64}", value)) and value != "0"*64


def unique(items):
    need(all(nonce(x) for x in items) and len(set(items)) == len(items), "separate commitments")


def load(folder, policy, series, reference):
    need(not sys.flags.optimize and policy in TYPES, "explicit storage semantics")
    unique([series, reference])
    data = [read(folder / name, 8 << 20) for name in ("blocks.ndjson", "proofs.ndjson")]
    sections = []
    for buf, count in zip(data, (END, 4), strict=True):
        lines = buf.splitlines()
        need(len(lines) == count, "record count")
        sections.append([lib["record"](x) for x in lines])
    blocks, paths = sections
    # A holder can shuffle either input. No replacement policy for duplicates.
    ids = [int(lib["scalar"](b["number"], 64)) for b in blocks]
    need(sorted(ids) == list(range(1, END + 1)), "one copy per height")
    need(len({p["address"] for p in paths}) == 4 and
         all("number" not in p and p["storageProof"] == [] for p in paths), "four account paths")
    tip = blocks[ids.index(END)]["hash"]
    lock = read(here.parents[2] / "funded-build.json", 1 << 20)
    plan = lib["reconstruct"](blocks, lock, END, tip, plan=True)
    roles = [[addr, next(p["codeHash"] for p in paths if p["address"] == addr)] for addr in plan["targets"]]
    binding = h(["caw/local-storage/1", roles])
    unique([series, reference, tip[2:], binding])
    need(reference == h(["caw/pre-cutoff-reference/1", "trial", series, END, tip, binding]),
         "independent reference")
    raw, proof = lib["reconstruct"](blocks + paths, lock, END, tip)
    result = engine["replay"](raw, proof, lock, END, tip, [], custody_profile=policy)
    views = result["views"]
    need([v["height"] for v in views] == list(range(5, END + 1)) and
         result["terminalAccountsProved"] == 4, "coverage")
    finish = views[-1]
    need(len(finish["names"]) == 2 and sum(len(x["posts"] or []) for x in finish["names"].values()) == 3
         and finish["reverted"] == 2 and finish["transactions"] == 29, "trial totals")
    check_transfer(views)
    context = h(["caw/cross-archive/1", series, reference, policy])
    seal = h(["body", context, [sha256(x).hexdigest() for x in data]])
    return views, context, seal


def check_transfer(views):
    before, after = views[19-5], views[20-5]
    need(before["names"].keys() == after["names"].keys() and len(after["names"]) == 2, "both names")
    need(len(after["ownership"]) == 1+len(before["ownership"]), "one change")
    move = after["ownership"][-1]
    key, left = next((k, x) for k, x in before["names"].items() if x["tokenId"] == move["ID"])
    right = after["names"][key]
    need(move["Block"] == 20 and left["tokenId"] == right["tokenId"] and
         left["owner"] == move["From"] and right["owner"] == move["To"] and
         move["From"] != move["To"] and int(left["Epoch"])+1 == int(right["Epoch"]), "owner")
    for field in ("Credit", "Stake", "Direct", "Rewards", "Pending"):
        need(left[field] == right[field] and int(left[field]) > 0, "value changed")
    need(left["posts"] == right["posts"] and
         any(p["Writer"] == left["owner"] and p["Block"] <= 19 and p["Epoch"] == left["Epoch"]
             for p in left["posts"]), "author")


def book(views, only):
    # Include every change, with publication text exactly once. No proof of
    # earlier storage or native wallet control is implied by these balances.
    last = views[-1]
    if only is not None:
        need(only in last["names"], "absent name")
    accounts = []
    for name in sorted(last["names"]):
        if only is not None and name != only:
            continue
        states = []
        for v in views:
            if name not in v["names"]:
                continue
            a = v["names"][name]
            state = {k: val for k, val in a.items() if k != "posts"}
            state["postIds"] = [p["ID"] for p in a["posts"] or []]
            if not states or states[-1]["account"] != state:
                states.append({"height": v["height"], "head": v["head"], "account": state})
        final = last["names"][name]
        accounts.append({"name": name, "changes": states, "posts": final["posts"] or [],
                         "transfers": [m for m in last["ownership"] if m["ID"] == final["tokenId"]]})
    return {"accounts": accounts, "finalTotals": {k: last[k] for k in (
        "height", "head", "totalCredit", "totalStaked", "escrow", "walletTokens")}}


def response(who, context, own, other, challenge, views):
    unique([context, own, other, challenge])
    need(who in ("body", "receipts") and len(views) == 166 and all(map(nonce, views)), "side")
    return h(["caw/compare-held-books/1", who, context, own, other, challenge, views])


def run(args):
    mode, folder, policy, series, reference, *more = args
    need(mode in ("seal", "book", "name", "answer", "check"), "mode")
    seq = [series, reference, *more]
    unique(seq)
    need(len(more) == dict(seal=0, book=1, name=1, answer=3, check=4)[mode], "arguments")
    views, context, stamp = load(Path(folder), policy, series, reference)
    facts = dict(scope="LOCAL_EXECUTED_BODIES", privateOutput=True, storagePolicy=policy,
                 blocks=170, views=166, transactions=29, reverts=2, names=2, posts=3,
                 directAccountPaths=4, directProofHeight=170, authenticatedInitialRoot=False,
                 independentCustody=False, outageWitnessed=False, worldStateProved=False,
                 publicFinality=False, signingEnabled=False)
    if mode == "seal":
        return dict(facts, seal=stamp)
    need(more[0] == stamp, "reopened a different archive")
    if mode in ("book", "name"):
        selected = None
        if mode == "name":
            need(not sys.stdin.isatty(), "private stdin")
            raw = sys.stdin.buffer.read(66)
            need(re.fullmatch(rb"[a-z0-9]{1,64}\n?", raw), "private selection")
            selected = raw.rstrip(b"\n").decode("ascii")
        return dict(facts, **book(views, selected))
    measures = [compare(v) for v in views]
    mine, other, challenge = more[:3]
    if mode == "answer":
        return dict(facts, answer=response("body", context, mine, other, challenge, measures))
    need(more[3] == response("receipts", context, other, mine, challenge, measures), "peer differs")
    target = next(a for a in book(views, None)["accounts"] if any(
        t["Block"] == 20 for t in a["transfers"]))
    return dict(facts, receiptViewsMatched=166, seal=stamp, changes=len(target["changes"]),
                sent=response("body", context, mine, other, challenge, measures),
                viewResult=h(["caw/paired-views/1", context, mine, other, challenge, measures]))


if __name__ == "__main__":
    try:
        if sys.stdout.isatty():
            raise ValueError("redirect to private file")
        answer = run(sys.argv[1:])
        print(json.dumps(answer, indent=2))
    except Exception:
        sys.exit("INCOMPLETE. Check the full local blocks, program paths, profile, prior pins and challenge.")
