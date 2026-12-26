"""Reopen the pinned E-01 inputs in EELS before comparing any Geth output."""
import json
from pathlib import Path
import sys

import prague_read as e
from prague_test import load, formatted
from carrier_check import once


def state_at(index, chain, probe, sender, label):
    ledger = chain.snapshot(probe)
    owner = ledger["Owners"][0]
    account = e.account(chain.state, e.raw(owner))
    code = chain.state.get_code(account.code_hash)
    e.need(e.keccak256(code) == account.code_hash, "owner code")
    tag = "contract" if code else "external"
    target = target_hash = ""
    if len(code) == 23 and code[:3] == bytes.fromhex("ef0100"):
        tag = "delegated"
        target = "0x" + code[3:].hex()
        expected = e.account(chain.state, code[3:]).code_hash
        body = chain.state.get_code(expected)
        e.need(body and expected == e.keccak256(body), "delegation fixture code")
        target_hash = "0x" + expected.hex()
    policy = dict(Kind=tag, Owner=owner, Epoch=ledger["Epochs"][0], ActionNonce=ledger["Nonces"][0],
                  AuthorityNonce=str(account.nonce), RuntimeHash="0x" + account.code_hash.hex(),
                  Target=target, TargetRuntimeHash=target_hash)
    payer = e.account(chain.state, sender)
    return dict(Index=index, Label=label, EnvelopeSender="0x"+sender.hex(),
                EnvelopeSenderNonce=str(payer.nonce), EnvelopeSenderWei=str(payer.balance),
                Policy=policy, Ledger=ledger)


def rebuild(archive):
    _, source, _, _ = e.load(6, Path(archive))
    rows, trials = [], []

    def observe(*args):
        rows.append(state_at(*args))
        index, branch, probe = args[:3]
        tx, _, _, _ = e.decode(source[index])
        if tx.to != probe:
            return
        at = e.num(source[index]["receipt"]["blockTimestamp"])
        deadline = int.from_bytes(tx.data[196:228], "big")
        for when in (at, deadline - 1, deadline, deadline + 1):
            item = once(branch, source[index], when)
            action = item["action"]
            e.need(action["Before"] == rows[-1]["Ledger"] and action["Terms"]["Deadline"] == deadline,
                   "copy of original pre-state")
            trials.append(dict(Index=index, At=when, Attempt=item["tx"], Payer=item["payer"],
                               NativeWei=item["wei"], Charge=action["TestCharge"], ID2=action["ToID2"],
                               ID3=action["ToID3"], Dust=action["Dust"], Gas=item["gas"],
                               Outcome=action["Outcome"], Duplicate=item["duplicate"], After=action["After"]))

    summary = e.run(6, Path(archive), visit=observe)
    e.need(list(range(17, 43)) == [row["Index"] for row in rows], "pre-state sequence")
    effects = []
    for row in rows:
        effect = summary["receipts"][row["Index"]]["action"]
        if effect:
            e.need(effect["Before"] == row["Ledger"] and effect["NativePayer"] == row["EnvelopeSender"],
                   "review context")
            effects.append(dict(effect, Label=row["Label"]))
    e.need(len(effects) == 14 and len(trials) == 56 and summary["matchedReceiptFields"] == 42, "fixture boundary")
    return dict(Trials=trials, Archive=e.FIXTURES[6][0], Readings=rows, Posts=effects)


def check(expected, other):
    # Compare exact JSON types too. Only normalize EVM addresses.
    def canonical(item):
        return json.dumps(formatted(item), sort_keys=True, allow_nan=False, separators=(",", ":"))
    e.need(canonical(expected) == canonical(other), "cross-engine disagreement")
    return canonical(expected)


def main(args):
    e.need(len(args) == 2, "wallet archive and Geth observation file")
    report = rebuild(args[0])
    other, _ = load(args[1])
    print(check(report, other))


if __name__ == "__main__":
    main(sys.argv[1:])
