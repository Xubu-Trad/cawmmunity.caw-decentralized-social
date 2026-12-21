"""Independent Prague retry and expiry controls, fixed #7 packet pair only.
Run in the pinned EELS environment from DIVERSITY.md. No code from a zip.
"""
import json
from pathlib import Path
import sys

import prague_read as e
from prague_read import need


def prefix(original):
    codes, setup, trace, rows = e.load(7, original)
    chain, count = e.Chain(), 0
    for step in trace:
        req = step["request"]
        method, args = req["method"], req["params"]
        if method == "evm_snapshot":
            break
        if method == "anvil_setBalance":
            amount = e.num(args[1])
            need(amount in (0, 10**21), "balance")
            e.fund(chain.state, e.raw(args[0]), amount)
        if method == "anvil_setCode":
            need(e.raw(args[0]) == e.TOKEN and e.raw(args[1]) == e.raw(codes["token"]["code"]), "code")
            a = e.account(chain.state, e.TOKEN)
            e.set_account(chain.state, e.TOKEN, e.Account(a.nonce, a.balance,
                          e.store_code(chain.state, e.raw(args[1]))))
        if method == "eth_sendRawTransaction":
            record = setup[count]
            need(record["raw"] == args[0] and record["hash"] == step["response"]["result"], "prefix")
            need(chain.run(record)["exact"], "original setup receipt")
            count += 1
    need(count == chain.height == 11, "missing setup")
    for key, program in codes.items():
        if key != "initialState":
            code = chain.state.get_code(e.account(chain.state, e.raw(program["address"])).code_hash)
            need(code and code == e.raw(program["code"]), "setup program")
    return chain, rows[4:6]


def once(start, row, at):
    chain = start.branch()
    tx, sender, digest, kind = e.decode(row)
    need(kind == 2 and e.chain_id(tx) == 31337 and tx.value == 0, "fixed packet")
    saved = row["receipt"]
    price = e.num(saved["effectiveGasPrice"])
    base = price - int(tx.max_priority_fee_per_gas)
    before = chain.snapshot(tx.to)
    first = e.account(chain.state, sender)
    chain.height += 1
    chain.at = at
    env = chain.env(base)
    out = e.vm.BlockOutput()
    e.fork.process_transaction(env, out, tx, e.Uint(0))
    got = e.decode_receipt(e.trie_get(out.receipts_trie, out.receipt_keys[-1]))
    e.apply_changes_to_state(chain.state, e.extract_block_diff(env.state))
    final = e.account(chain.state, sender)
    gas = int(out.block_gas_used)
    charge = int(first.balance) - int(final.balance)
    need(charge == gas * price and int(first.nonce) == int(tx.nonce) and
         int(final.nonce) == int(tx.nonce)+1, "payer state")
    after = chain.snapshot(tx.to)
    action = e.analyze(tx, got, at, before, after)
    # Repeat the whole signed envelope, with no second hash or sponsor.
    later = chain.env(base)
    try:
        e.fork.process_transaction(later, out, tx, e.Uint(1))
    except e.fork.NonceMismatchError as ex:
        need("nonce too low" in str(ex), "second native nonce")
    else:
        raise ValueError("duplicate was accepted")
    need(int(out.block_gas_used) == gas and len(out.receipt_keys) == 1 and
         e.account(chain.state, sender) == final and chain.snapshot(tx.to) == after, "duplicate cost")
    return dict(when=at, tx="0x"+digest.hex(), payer="0x"+sender.hex(), gas=gas,
                wei=str(charge), action=action, duplicate="REJECTED_OLD_NATIVE_NONCE")


def unique(items):
    result = dict(items)
    need(len(items) == len(result), "duplicate key")
    return result


def compare(zip_path, go):
    chain, pair = prefix(zip_path)
    need(e.decode(pair[0])[2] != e.decode(pair[1])[2] and
         e.decode(pair[0])[0].data == e.decode(pair[1])[0].data, "two different payers for one post")
    with go.open("rb") as stream:
        logs = stream.read((1 << 20) + 1)
    need(len(logs) <= (1 << 20), "bounded results")
    lines = logs.decode("utf-8").splitlines()
    bodies = [json.loads(line[7:], object_pairs_hook=unique) for line in lines if line.startswith("RESULT ")]
    need(len(bodies) == 1 and "PASS" in lines, "successful Go exercise")
    report = bodies[0]
    need(report["Scope"] == "LOCAL_FIXED_E01_COUNTERFACTUAL" and
         report["InputSHA256"] == e.FIXTURES[7][0] and len(report["Cases"]) == 16 and
         all(report[k] is False for k in ["PublicInclusion","IndependentOperators","Wallet","Signing"]), "scope")
    timestamps = [s for s in lines if s.startswith("CLOCK ")]
    expected, samples, results = [], {}, []
    for i, row in enumerate(pair):
        run = once(chain, row, e.num(row["receipt"]["blockTimestamp"]))
        need(run["action"]["Outcome"] == "SETTLED", "valid post")
        samples[run["tx"]] = run
        limit = run["action"]["Terms"]["Deadline"]
        timed = []
        for at in (limit - 1, limit, limit + 1):
            control = once(chain, row, at)
            status = int(at < limit)
            need((control["action"]["Outcome"] == "SETTLED") == bool(status), "expiry")
            expected.append("CLOCK {} {} {} {} {} {}".format(i, at, limit, status, control["gas"], control["wei"]))
            timed.append(dict(time=at, settled=bool(status), gas=control["gas"], wei=control["wei"]))
        results.append(dict(transaction=run["tx"], payer=run["payer"], seconds=timed,
                            duplicate=run["duplicate"]))
    need(timestamps == expected, "expiry differences")
    observed = set()
    for case in report["Cases"]:
        a, b, fault = case["First"], case["Second"], case["Fault"]
        need({a,b} == {"python","go"} and fault in ("silent","lost","empty","refuse")
             and case["Reopened"] is True and case["SameEnvelope"] is True
             and case["SenderStatus"] == "UNKNOWN_UNTIL_EXECUTED"
             and case["FirstAck"] is (fault == "empty"), "delivery conditions")
        applied = case["Results"]
        need(len(applied) == (2 if fault == "lost" else 1), "arrival count")
        tx = applied[0]["Hash"]
        need(isinstance(tx, str) and tx in samples, "unrecognized packet")
        observed.add((tx, a, fault))
        sample = samples[tx]
        effect = sample["action"]
        for pos, data in enumerate(applied):
            need(data["Transport"] == (a if not pos and fault == "lost" else b) and
                 data["Hash"] == tx and data["Payer"].lower() == sample["payer"] and
                 data["Result"] == (sample["duplicate"] if pos else effect["Outcome"]) and
                 type(data["Gas"]) is int and data["Gas"] == (0 if pos else sample["gas"]) and
                 data["GasWei"] == ("0" if pos else sample["wei"]), "same packet")
            for name, tag in zip(("Charge","ID2","ID3","Residual"), ("TestCharge","ToID2","ToID3","Dust")):
                need(data[name] == ("0" if pos else effect[tag]), "account effect")
    need(len(observed) == 16, "missing transport order or payer")
    return dict(scope="OFFLINE_E01_TRANSPORT", operatorCount=1, transportCases=len(observed),
                actualInclusion=False, signedNewData=False, publicRelease=False, comparison=results)


if __name__ == "__main__":
    need(len(sys.argv) == 3, "original archive, Go output")
    print(json.dumps(compare(*map(Path, sys.argv[1:])), indent=2))
