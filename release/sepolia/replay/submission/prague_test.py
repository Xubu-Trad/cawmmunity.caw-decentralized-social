"""Offline comparison of two already-computed execution reports.

Run after both engines have exited. No executable code is read from evidence.
Compare observed values before making a redacted, reproducible scorecard.
"""
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import re
import stat
import sys


def check(ok):
    if not ok:
        raise ValueError("disagreement")


def load(path):
    src = Path(path)
    meta = src.lstat()
    check(stat.S_ISREG(meta.st_mode) and 0 < meta.st_size <= 2 << 20)
    with src.open("rb") as f:
        data = f.read((2 << 20)+1)
    check(0 < len(data) == meta.st_size)

    def unique(pairs):
        obj = dict(pairs)
        check(len(obj) == len(pairs))
        return obj

    return json.loads(data, object_pairs_hook=unique), sha256(data).hexdigest()


def formatted(item, key=None):
    if type(item) is list:
        return [formatted(x, key) for x in item]
    if type(item) is dict:
        return {k: formatted(v, k) for k, v in item.items()}
    if key in ("Owners", "Address", "NativePayer"):
        check(type(item) is str and re.fullmatch("0x[0-9a-fA-F]{40}", item))
        return item.lower()
    return item


def compare(observed, expected):
    # A case name is a display label, not an input to execution.
    other = {k: v for k, v in expected.items() if k != "Label"}
    canonical = lambda v: json.dumps(formatted(v), sort_keys=True, allow_nan=False)
    check(canonical(observed) == canonical(other))


def match(data, geth, outage):
    check(data["scope"] == "LOCAL_EELS_PRAGUE_ONLY" and all(data[k] is False for k in (
        "allReceiptsMatched", "publicInclusion", "originalOpeningStateKnown", "independentCustody", "publicRelease")))
    check(geth["StrictComparison"] == "INCOMPLETE_ISSUE6_INITIAL_DELEGATION_GAS" and geth["FundedRelease"] is False)
    check(all(outage[k] is False for k in ("PublicInclusionProved", "OperatorIndependence", "RealPayment", "WalletUsed")))
    cases = []
    for key, old_key in (("wallet", "Wallet"), ("routes", "Relay")):
        current, previous = data[key], geth[old_key]
        txs = current["receipts"]
        check(current["inputSHA256"] == previous["ZipSHA256"])
        check(current["transactions"] == len(txs) == previous["Transactions"])
        check(current["matchedReceiptFields"] == previous["ExactReceipts"] == sum(t["exact"] for t in txs))
        check(current["setCode"] == previous["AppliedAuthorizations"] == sum(t["type"] == 4 for t in txs))
        check(current["snapshots"] == previous["Cases"] and sum(t["logs"] for t in txs) == previous["Events"])
        check(current["reads"] == {k: previous[k] for k in
              ("Calls", "ReadReverts", "CodeQueries", "NonceQueries", "NativeBalanceQueries")})
        posts = [x["action"] for x in txs if x["action"] is not None]
        check(len(posts) == len(previous["Posts"]) == (14 if key == "wallet" else 23))
        for ours, other in zip(posts, previous["Posts"]):
            compare(ours, other)
        check(sum(p["Outcome"] == "SETTLED" for p in posts) == previous["Settled"])
        check(sum(p["Outcome"] == "REVERTED" for p in posts) == previous["Reverted"])
        cases.append(dict(issue=previous["Issue"], checkedReceiptMatches=previous["ExactReceipts"],
                          executed=len(txs), authorizations=previous["AppliedAuthorizations"],
                          postsCompared=len(posts), posted=previous["Settled"], failed=previous["Reverted"],
                          queryTotals=current["reads"]))
    prior = geth["Wallet"]["Gate"]
    gap = data["wallet"]["gap"]
    check(prior["OpeningBalanceAuthenticated"] is False and gap["prestateKnown"] is False and gap["openingWei"] == [0, 1, 2])
    check(gap["label"] == prior["Label"] and gap["recorded"] == prior["Recorded"] == 36800)
    check(gap["computedGas"] == [prior["Empty"], prior["OneWeiControl"], 36800] == [46000, 36800, 36800])
    check(len(outage["Paths"]) == len(data["routes"]["alternateOrders"]) == 2)
    transitions = []
    for path, test in zip(outage["Paths"], data["routes"]["alternateOrders"]):
        disclosure, outcomes = path["Disclosure"], path["Outcomes"]
        check(test["winner"] == disclosure["Route"] and len(test["applied"]) == len(outcomes) == 2)
        steps = [x["action"] for x in test["applied"]]
        compare(steps[0], disclosure["Estimate"])
        for ours, other in zip(steps, outcomes):
            compare(ours, other)
        check(steps[0]["After"] == steps[1]["Before"] == steps[1]["After"])
        check(steps[0]["Native"]["After"] == steps[1]["Native"]["Before"])
        check(steps[0]["Outcome"] == "SETTLED" and steps[1]["Outcome"] == "REVERTED")
        transitions.append(dict(first=test["winner"], gasByPosition=[x["GasUsed"] for x in steps],
                                nativeWeiByPosition=[x["NativeWei"] for x in steps],
                                chargeByPosition=[x["TestCharge"] for x in steps],
                                nonceByPosition=[[n["Nonce"] for n in x["Native"]["After"]] for x in steps]))
    check([x["first"] for x in transitions] == ["relay", "alternate"])
    return dict(scope="PRAGUE_E01_LOCAL_HISTORY_AND_COMPETITION", cases=cases,
                scenarios=transitions, unresolved=gap, exactAgreementWithCapture=False,
                publicRelayTested=False, independentCustody=False, publicRelease=False)


def verify(args):
    check(len(args) == 3)
    (candidate, pin), (go, report), (routes, routes_pin) = map(load, args)
    check(report == "15896c760730b0fcff5c038f42a58f95586f11075396e8859fbfee6d4892c9cd")
    check(routes_pin == "d2a8e37a891200db83604d43ce5989dade149bb5d2d3feb8089a40dcc7fdfe61")
    result = match(candidate, go, routes)
    probes = 0
    for key in ("wallet", "routes"):
        for index, tx in enumerate(candidate[key]["receipts"]):
            action = tx["action"]
            if not action:
                continue
            for part in ("Before", "After"):
                for field in ("Credits", "Owners", "Stakes", "Nonces", "Epochs"):
                    modified = deepcopy(candidate)
                    target = modified[key]["receipts"][index]["action"][part]
                    target[field][0] = "0x" + "ab"*20 if field == "Owners" else "-1"
                    require_refusal(modified, go, routes)
                    probes += 1
    for path in range(2):
        for entry in range(2):
            for field in ("GasUsed", "ToID2", "ToID3", "Dust", "NativeWei", "TestCharge", "Terms", "AttemptHash"):
                modified = deepcopy(candidate)
                item = modified["routes"]["alternateOrders"][path]["applied"][entry]["action"]
                item[field] = "invalid"
                require_refusal(modified, go, routes)
                probes += 1
            for account in range(2):
                for field in ("Nonce", "Wei"):
                    modified = deepcopy(candidate)
                    item = modified["routes"]["alternateOrders"][path]["applied"][entry]["action"]
                    item["Native"]["After"][account][field] = "-1"
                    require_refusal(modified, go, routes)
                    probes += 1
    check(probes == 418)
    return dict(result, files=dict(python=pin, geth=report, alternatives=routes_pin), rejectedChanges=probes)


def require_refusal(candidate, go, routes):
    try:
        match(candidate, go, routes)
    except ValueError:
        return
    raise ValueError("changed result accepted")


if __name__ == "__main__":
    try:
        print(json.dumps(verify(sys.argv[1:]), indent=2))
    except (OSError, ValueError, TypeError, KeyError, AttributeError, RecursionError, IndexError, OverflowError):
        print("INCOMPLETE. Check both Prague runs and the pinned reports.", file=sys.stderr)
        sys.exit(2)
