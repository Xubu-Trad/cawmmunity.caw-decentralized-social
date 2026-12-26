"""Companion check for WD-27's public C-001 record. No archive code is imported."""
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
import json
import sys
from zipfile import ZipFile

PIN = "bcb74ad6ccd7e0b68731969f23630e51c6ecc480801810802617dc2d18e4ceef"
SETUP = ("setup_fund_payer1", "setup_fund_payer2", "setup_approve_zero",
         "setup_approve_dead", "setup_approve_lock")
HISTORY = (
    "direct_zero minter_zero direct_dead minter_dead minter_lock duplicate_name "
    "no_allowance setup_approve_payer3_dead no_balance control_dead_zero_amount "
    "control_normal s1_valid s2_replay s3_altered_name s5_wrong_signer s6_expired "
    "s10_zero_destination s4_altered_amount s4_signature_mismatch "
    "s7_cross_deployment_replay s8_truncated_signature s8_high_s_signature "
    "s9_signed_no_allowance s9_signed_no_balance"
).split()
SUCCEEDED = set("direct_dead minter_dead minter_lock setup_approve_payer3_dead "
                "control_dead_zero_amount control_normal s1_valid".split())


def require(ok, condition):
    if not ok:
        raise ValueError(condition)


def exact(left, right):
    # In Python, True == 1. Compare serialized types as well as values.
    return json.dumps(left, sort_keys=True) == json.dumps(right, sort_keys=True)


def unique(pairs):
    record = dict(pairs)
    require(len(record) == len(pairs), "duplicate key")
    return record


def read(path):
    with open(path, "rb") as stream:
        data = stream.read(1024 * 1024)
        require(not stream.read(1) and sha256(data).hexdigest() == PIN, "package digest")
    # Read exactly two bounded data members. No extraction and no code execution.
    with ZipFile(BytesIO(data)) as z:
        require(len(z.namelist()) == len(set(z.namelist())), "duplicate member")
        def member(name):
            require(z.getinfo(name).file_size < 3_000_000, "size")
            return json.loads(z.read(name).decode("utf-8"), object_pairs_hook=unique)
        return member("result-7.json"), member("history-7.json")


def check(run, history):
    require(run["schema"] == "caw-c001-destinations/1" and
            history["schema"] == "caw-c001-history/1", "format")
    require(run["complete"] is True and run["experiment_executed"] is True and
            run["stop_reason"] is None and run["public_transaction_broadcast"] is False and
            run["real_wallet_used"] is False, "status")
    require(exact(run["history"], history), "embedded history")
    m = history["manifest"]
    require(m["fee"] == run["fee_base_units"] == "7", "test amount")
    require(m["zero"] == "0x" + "0"*40 and m["dead"] == "0x" + "0"*36 + "dead",
            "destination")
    require(m["minter_destinations"] == {m["minters"][k]: m[k] for k in ("zero", "dead", "lock")},
            "minter")
    cases = run["cases"]
    require([v["label"] for v in cases] == list(SETUP) + HISTORY and
            [v["label"] for v in history["cases"]] == HISTORY, "case order")
    first = cases[0]["before"]
    prior = first
    for i, row in enumerate(cases):
        require(exact(prior, row["before"]), "discontinuous state")
        want = i < 5 or row["label"] in SUCCEEDED
        require(row["expect_success"] is want and row["success"] is want, "outcome")
        require(row["after"]["total_supply"] == first["total_supply"], "supply")
        if i < 5:
            expected = deepcopy(prior)
            events = []
            if i < 2:
                source, target = m["funder"], m["payers"][i]
                balances = expected["balances"]
                require(balances[target] == "0" and int(balances[source]) >= 100, "funding")
                balances[target] = "100"
                balances[source] = str(int(balances[source])-100)
                events.append({"kind": "Transfer", "from": source, "to": target, "value": "100"})
            else:
                spender = m["minters"][("zero", "dead", "lock")[i-2]]
                key = m["payers"][0] + ">" + spender
                require(expected["allowances"][key] == "0", "prior allowance")
                expected["allowances"][key] = "1000"
            require(exact(expected, row["after"]) and exact(row["events"], events),
                    "setup effects")
            if i == 4:
                require(exact(row["after"], history["initial"]), "setup handoff")
        else:
            h = history["cases"][i-5]
            require(h["expect_success"] is want and len(h["txs"]) == 1, "case")
            tx = h["txs"][0]
            require(tx["status"] == ("success" if want else "revert") and
                    exact(row["events"], tx["events"]) and exact(row["after"], h["state_after"]),
                    "transaction record")
            if not want:
                require(not row["events"] and exact(row["before"], row["after"]), "failed effects")
        prior = row["after"]
    return {"scope": "PINNED_RECORDS_ONLY", "setup": 5, "linkedBoundaries": len(cases)-1,
            "history": len(HISTORY), "successesAfterSetup": len(SUCCEEDED),
            "revertsAfterSetup": len(HISTORY)-len(SUCCEEDED), "supplyUnchanged": True,
            "executionAuthenticated": False, "ruleResolved": False, "releaseAuthorized": False}


def controls(run, history):
    edits = [
        lambda r: r["cases"][0].update(success=False),
        lambda r: r["cases"][4]["after"].update(total_supply="0"),
        lambda r: r["cases"][5]["after"].update(total_supply="0"),
        lambda r: r["cases"][0].update(label="unrecognized"),
        lambda r: r["cases"][5].update(success=True),
        lambda r: r.update(complete=False),
        lambda r: r["history"].update(cases=[]),
        lambda r: r["cases"][8].update(events=[]),
        lambda r: r["cases"][4]["before"].update(total_supply="0"),
        lambda r: r["cases"][1].update(success=1),
        lambda r: r["cases"][2].update(events=[{"kind":"Transfer"}]),
        lambda r: r.update(public_transaction_broadcast=True)
    ]
    for edit in edits:
        other = deepcopy(run)
        edit(other)
        try:
            check(other, history)
        except ValueError:
            continue
        raise RuntimeError("changed record accepted")
    return len(edits)


if __name__ == "__main__":
    require(len(sys.argv) == 2, "supply the pinned v2 ZIP")
    original, events = read(sys.argv[1])
    result = check(original, events)
    result["changesRejected"] = controls(original, events)
    print(json.dumps(result, indent=2))
