"""Synthetic complete-state reference, controls and sealed historical checks."""
from copy import deepcopy
from dataclasses import asdict, replace
import os
from pathlib import Path
import unittest

from eth_keys import keys
import rlp
from trie import HexaryTrie

from common import EMPTY_OMMERS, EMPTY_TRIE, Rejected, digest, encoded, hx, keccak, load, raw
from comparison import receipt_evidence
from context import (BASE_COMMIT, BASE_TREE, EXECUTION_COMMIT, EXECUTION_TREE, FINALIZATION,
                     FOUNDRY_SOURCE, PROFILE, git_blob, header_hash)
from contract_commitment import authenticate_state, commit, derive, storage_proofs, update_storage
from contract_compare import compare, compare_values, load_pinned
from contract_context import prepare
from contract_verifier import compute, identity
from london_contract import execute

EVIDENCE = Path(os.environ["OI09_CONTRACT_CASE_OUTPUT"])
HISTORY = Path(os.environ["OI09_CONTRACT_HISTORY"])
KEY = keys.PrivateKey(keccak(b"OI09 R02C disposable public synthetic signer"))
SENDER = KEY.public_key.to_canonical_address()
CONTRACT = bytes.fromhex("43" * 20)
BENEFICIARY = bytes.fromhex("57" * 20)
OTHER = bytes.fromhex("b7" * 20)
GAS_LIMIT = 30_000_000
BASE_FEE = 875_000_000
PRICES = (2_000_000_000, 3_000_000_000, 4_000_000_000, 5_000_000_000)
START_BALANCES = dict(zip((SENDER, CONTRACT, BENEFICIARY, OTHER),
                          (10**18, 10**17, 12345678, 87654321)))
DEPENDENCY = "0x4784fb4f62cc58a00b3ae50ff62c0a3672be2328c21840707284bb09a77ca21a"


def save(name, obj):
    EVIDENCE.mkdir(exist_ok=True, parents=True)
    (EVIDENCE / (name + ".json")).write_bytes(encoded(obj))


def encode_header(parent, number, root, wire=None, gas=0, receipt_root=EMPTY_TRIE):
    bodies = HexaryTrie({})
    if wire is not None:
        bodies[rlp.encode(0)] = wire
    h = {"hash": hx(bytes(32)), "parentHash": hx(parent), "sha3Uncles": hx(EMPTY_OMMERS),
         "miner": hx(BENEFICIARY), "stateRoot": hx(root), "transactionsRoot": hx(bodies.root_hash),
         "receiptsRoot": hx(receipt_root), "logsBloom": hx(bytes(256)), "difficulty": "0x0",
         "number": hex(number), "gasLimit": hex(GAS_LIMIT), "gasUsed": hex(gas),
         "timestamp": hex(2_400_000_000 + number), "extraData": "0x", "mixHash": hx(bytes(32)),
         "nonce": hx(bytes(8)), "baseFeePerGas": hex(10**9 if number == 1 else BASE_FEE),
         "totalDifficulty": "0x0", "size": "0x0", "uncles": [],
         "transactions": [] if wire is None else [hx(keccak(wire))]}
    h["hash"] = header_hash(h)
    return h


def dense_state(bytecode, slots, balances, sender_nonce):
    """Populate full tries from preselected complete account/slot values."""
    storage, state = HexaryTrie({}), HexaryTrie({})
    for slot, value in slots.items():
        if value:
            storage[keccak(slot.to_bytes(32, "big"))] = rlp.encode(value)
    rows = {}
    for address, balance in balances.items():
        nonce = sender_nonce if address == SENDER else 0
        code = bytecode if address == CONTRACT else b""
        storage_root = storage.root_hash if address == CONTRACT else EMPTY_TRIE
        rows[address] = (nonce, balance, storage_root, code)
        state[keccak(address)] = rlp.encode([nonce, balance, storage_root, keccak(code)])
    return state, storage, rows


def proof(trie, key):
    if trie.root_hash == EMPTY_TRIE:
        return ["0x80"]
    return [hx(rlp.encode(node)) for node in trie.get_proof(key)]


def witness_values(state, storage, rows, slots, witnessed):
    result = []
    for address in (SENDER, CONTRACT, BENEFICIARY):
        nonce, balance, storage_root, code = rows[address]
        entries = []
        if address == CONTRACT:
            for slot in sorted(witnessed):
                slot_raw = slot.to_bytes(32, "big")
                entries.append({"key": hx(slot_raw), "value": hex(slots.get(slot, 0)),
                               "proof": proof(storage, keccak(slot_raw))})
        result.append({"code": hx(code), "proof": {"address": hx(address), "nonce": hex(nonce),
             "balance": hex(balance), "storageHash": hx(storage_root), "codeHash": hx(keccak(code)),
             "accountProof": proof(state, keccak(address)), "storageProof": entries}})
    return result


def synthetic(code, before, after, witnessed, gas, status, price, gas_limit=93_000):
    bytecode = bytes.fromhex(code)
    sign_fields = [0, price, gas_limit, CONTRACT, 0, b""]
    sig = KEY.sign_msg_hash(keccak(rlp.encode(sign_fields + [31337, 0, 0])))
    wire = rlp.encode(sign_fields + [2 * 31337 + 35 + sig.v, sig.r, sig.s])
    parent, parent_storage, parent_rows = dense_state(bytecode, before, START_BALANCES, 0)
    post = {**START_BALANCES, SENDER: START_BALANCES[SENDER] - gas * price,
            BENEFICIARY: START_BALANCES[BENEFICIARY] + gas * (price - BASE_FEE)}
    child, child_storage, child_rows = dense_state(bytecode, after, post, 1)
    parent_h = encode_header(bytes(32), 1, parent.root_hash)
    receipt_trie = HexaryTrie({})
    receipt_trie[rlp.encode(0)] = rlp.encode([status, gas, bytes(256), []])
    child_h = encode_header(raw(parent_h["hash"]), 2, child.root_hash, wire, gas, receipt_trie.root_hash)
    receipt = {"type": "0x0", "status": hex(status), "cumulativeGasUsed": hex(gas), "logs": [],
               "logsBloom": hx(bytes(256)), "transactionHash": hx(keccak(wire)), "transactionIndex": "0x0",
               "blockHash": child_h["hash"], "blockNumber": child_h["number"], "gasUsed": hex(gas),
               "effectiveGasPrice": hex(price), "blobGasPrice": "0x0", "from": hx(SENDER), "to": hx(CONTRACT),
               "contractAddress": None, "blockTimestamp": int(child_h["timestamp"], 16)}
    fixture = {"schema": "caw-signed-contract-capture/1", "status": "captured", "rawTransaction": hx(wire),
               "transactionHash": hx(keccak(wire)), "accounts": list(map(hx, (SENDER, CONTRACT, BENEFICIARY))),
               "localOnly": True, "publicChainAuthenticated": False, "rawCaptureSha256": "0"*64,
               "parent": {"header": parent_h, "witnesses": witness_values(parent, parent_storage, parent_rows,
                                                                         before, witnessed)},
               "child": {"header": child_h, "witnesses": witness_values(child, child_storage, child_rows,
                                                                       after, witnessed)},
               "receipt": receipt}
    data = encoded(fixture)
    selected = {"schema": "oi09-contract-context/1", "capture_schema": fixture["schema"],
                "fixture_path": "synthetic/contract-fixture.json", "fixture_git_blob": git_blob(data),
                "fixture_sha256": digest(data), "execution_commit": EXECUTION_COMMIT,
                "execution_tree": EXECUTION_TREE, "contribution_base_commit": BASE_COMMIT,
                "contribution_base_tree": BASE_TREE, "parent_header_hash": parent_h["hash"],
                "parent_state_root": hx(parent.root_hash), "child_header_hash": child_h["hash"],
                "transaction_hash": fixture["transactionHash"], "transaction_count": 1, "transaction_index": 0,
                "chain_id": 31337, "profile": PROFILE, "fee_recipient": hx(BENEFICIARY), "base_fee": BASE_FEE,
                "block_gas_limit": GAS_LIMIT, "finalization_policy": FINALIZATION,
                "finalization_source_commit": FOUNDRY_SOURCE, "contract_address": hx(CONTRACT),
                "contract_code_hash": hx(keccak(bytecode)),
                "storage_slots": [f"0x{slot:064x}" for slot in sorted(witnessed)]}
    return fixture, selected


def historical(case):
    d = HISTORY / case
    return tuple((d / n).read_bytes() for n in ("fixture.json", "selected_context.json", "computed.json"))


class ContractControls(unittest.TestCase):
    def reject(self, label, reason, operation, inputs):
        try:
            operation()
        except Rejected as exc:
            self.assertIn(reason, str(exc))
            save(label, {"observed": str(exc), "expected": reason, "inputs": inputs, "result": "REJECTED"})
        else:
            self.fail(label + " accepted")

    def test_historical_records(self):
        historical_roots = set()
        transaction_hashes = set()
        # R-02A checks are expectations only. No fixture labels are passed to execution.
        expectations = {"contract": (26012, 0, 0, 26012, 1, [8]), "revert": (26018, 0, 0, 26018, 0, [7]),
                        "clear": (26006, 4800, 4800, 21206, 1, [0]), "cap": (31012, 9600, 6202, 24810, 1, [0, 0])}
        for name, expected in expectations.items():
            with self.subTest(name=name):
                f, c, r = historical(name)
                rec = load(r)
                e = rec["execution"]
                row = tuple(e[k] for k in ("pre_refund_gas", "refund_counter", "applied_refund", "gas_used", "status"))
                self.assertEqual((*row, list(e["resulting_slots"].values())), expected)
                self.assertEqual(compare(rec, digest(r), f, load(c))["disposition"], "MATCH")
                s = rec["commitment"]["storage"]
                if name == "revert":
                    self.assertEqual(e["discarded"], [[0, 7, 8]])
                    self.assertEqual(e["committed"], [])
                    self.assertEqual(s["parent_storage_root"], s["computed_storage_root"])
                    self.assertEqual(rec["commitment"]["accounts"][0]["new_nonce"], 1)
                    self.assertGreater(rec["transaction"]["total_fee"], 0)
                if name in {"clear", "cap"}:
                    self.assertEqual(hx(EMPTY_TRIE), s["computed_storage_root"])
                    self.assertTrue(all(step["action"] == "DELETE" for step in s["mutations"]))
                historical_roots.add(rec["finalized_local_block_state_root"])
                transaction_hashes.add(rec["transaction"]["hash"])
        self.assertEqual(len(historical_roots), 4)
        self.assertEqual(len(transaction_hashes), 1)

    def test_refund_cap_needs_authenticated_sibling(self):
        f, _, _ = historical("cap")
        contract = load(f)["parent"]["witnesses"][1]["proof"]
        root = raw(contract["storageHash"])
        values, db = storage_proofs(root, contract["storageProof"][:1])
        self.reject("p04_missing_deletion_sibling", "MISSING_STORAGE_UPDATE_NODE " + DEPENDENCY,
                    lambda: update_storage(root, db, ((0, values[0], 0),)), contract["storageProof"][:1])
        values, db = storage_proofs(root, contract["storageProof"])
        self.assertIn(raw(DEPENDENCY), db)
        updated, observation = update_storage(root, db, tuple((s, n, 0) for s, n in sorted(values.items())))
        self.assertEqual(updated, EMPTY_TRIE)
        save("p04_combined_deletion", observation)

    def test_context_and_witness_controls(self):
        f, c, _ = historical("contract")
        package = prepare(f, load(c))
        pin = digest(c)
        self.reject("p05_wrong_context", "CONTEXT_PIN_MISMATCH",
                    lambda: compute(encoded(package), "0"*64), package)
        foreign = deepcopy(package)
        foreign["context"]["base_fee"] += 1
        foreign["context_sha256"] = digest(encoded(foreign["context"]))
        self.reject("p05_rehashed_unauthorized_context", "CONTEXT_PIN_MISMATCH",
                    lambda: compute(encoded(foreign), pin), foreign)
        foreign["context"]["profile"] = "shanghai"
        foreign["context_sha256"] = digest(encoded(foreign["context"]))
        self.reject("p05_unsupported_profile", "UNSUPPORTED_FINALIZATION_POLICY",
                    lambda: compute(encoded(foreign), foreign["context_sha256"]), foreign)
        cases = {"code": "CODE_HASH_MISMATCH", "corrupt": "MISSING_STORAGE_PROOF_NODE",
                 "missing": "STORAGE_PROOF_COUNT", "wrong_storage_root": "ACCOUNT_METADATA_MISMATCH"}
        for name, reason in cases.items():
            with self.subTest(name=name):
                p = deepcopy(package)
                v = p["parent_witnesses"][1]
                if name == "code":
                    v["code"] = "0x00"
                elif name == "missing":
                    v["proof"]["storageProof"] = []
                elif name == "wrong_storage_root":
                    v["proof"]["storageHash"] = hx(EMPTY_TRIE)
                else:
                    leaf = v["proof"]["storageProof"][0]["proof"][0]
                    v["proof"]["storageProof"][0]["proof"][0] = leaf[:-2] + "09"
                self.reject("p05_witness_" + name, reason, lambda: compute(encoded(p), pin), p)

    def test_delta_authorization(self):
        f, c, _ = historical("contract")
        ctx = load(c)
        package = prepare(f, ctx)
        from contract_context import open_package

        _, tx = open_package(encoded(package), digest(c))
        witnesses = package["parent_witnesses"]
        state = authenticate_state(raw(ctx["parent_state_root"]), witnesses, ctx, tx)
        delta = derive(tx, ctx, state)
        a = delta.accounts[0]
        variants = [
            ("preimage", "ACCOUNT_PREIMAGE_MISMATCH",
             replace(delta, accounts=(replace(a, old=replace(a.old, balance=a.old.balance-1)), *delta.accounts[1:]))),
            ("account", "UNAUTHORIZED_ACCOUNT_DELTA",
             replace(delta, accounts=(replace(a, new=replace(a.new, balance=a.new.balance+1)), *delta.accounts[1:]))),
            ("storage", "UNAUTHORIZED_STORAGE_DELTA",
             replace(delta, execution=replace(delta.execution, committed=((0, 7, 9),))))]
        for name, reason, proposal in variants:
            mutation = {"account_preimages": [hx(a.old.rlp_bytes()) for a in proposal.accounts],
                        "account_postimages": [hx(a.new.rlp_bytes()) for a in proposal.accounts],
                        "execution": asdict(proposal.execution)}
            self.reject("p05_delta_" + name, reason, lambda: commit(tx, ctx, witnesses, proposal),
                        {"package": package, "proposed": mutation})

    def test_execution_rules_with_valid_synthetic_identity(self):
        for name, code, reason in [
            ("external_account", "60003100", "UNSUPPORTED_OPCODE 0x31"),
            ("opcode", "60005000", "UNSUPPORTED_OPCODE 0x50"),
            ("unwitnessed_slot", "60015400", "UNAUTHENTICATED_STORAGE_ACCESS"),
            ("stack", "0100", "STACK_UNDERFLOW"),
            ("truncated_push", "60", "TRUNCATED_PUSH1"),
            ("nonzero_revert", "60016000fd", "UNSUPPORTED_REVERT_OUTPUT"),
        ]:
            with self.subTest(name=name):
                f, ctx = synthetic(code, {0: 5}, {0: 5}, {0}, 21000, 1, PRICES[0])
                p = prepare(encoded(f), ctx)
                self.reject("p05_runtime_" + name, reason,
                            lambda: compute(encoded(p), digest(encoded(ctx))), p)

    def test_cross_fixture_same_transaction(self):
        f, c, r = historical("contract")
        other, oc, _ = historical("revert")
        self.assertEqual(load(f)["transactionHash"], load(other)["transactionHash"])
        self.reject("p05_cross_input", "CONTEXT_PIN_MISMATCH",
                    lambda: compute(encoded(prepare(f, load(c))), digest(oc)),
                    {"input": prepare(f, load(c)), "wrong_selected_pin": digest(oc)})
        self.reject("p05_cross_record", "COMPUTATION_INPUT_BINDING",
                    lambda: compare(load(r), digest(r), other, load(oc)),
                    {"record_sha256": digest(r), "other_fixture_sha256": digest(other)})

    def test_fresh_complete_state_reference(self):
        specs = [
            ("increment", "60005460030160005500", {0:19, 9:55}, {0:22, 9:55}, {0}, 26012, 1, 0, 0, 0),
            ("revert", "600060005560006000fd", {0:31}, {0:31}, {0}, 26012, 0, 4800, 0, 0),
            ("clear", "600060005500", {0:23}, {}, {0}, 21206, 1, 4800, 4800, 4800),
            ("cap", "60016002016000600055600060015500", {0:29, 1:47}, {}, {0,1},
             24817, 1, 9600, 9600, 6204),
        ]
        for price, case in zip(PRICES, specs):
            name, code, start, end, witnessed, gas, status, tentative, refund, applied = case
            with self.subTest(name=name):
                fixture, ctx = synthetic(code, start, end, witnessed, gas, status, price)
                fixture_bytes = encoded(fixture)
                p = prepare(fixture_bytes, ctx)
                rec = compute(encoded(p), digest(encoded(ctx)))
                calc = rec["execution"]
                self.assertEqual(tuple(calc[k] for k in ("gas_used", "status", "tentative_refund_counter",
                                                       "refund_counter", "applied_refund")),
                                 (gas, status, tentative, refund, applied))
                comparison = compare(rec, digest(encoded(rec)), fixture_bytes, ctx)
                self.assertEqual(comparison["disposition"], "MATCH")
                if name == "revert":
                    self.assertEqual(calc["discarded"], ((0, 31, 0),))
                    self.assertFalse(calc["committed"])
                if name == "increment":
                    before = rec["commitment"]["storage"]["before"]["opaque"]
                    self.assertTrue(before)
                    self.assertEqual(before, rec["commitment"]["storage"]["after"]["opaque"])
                _, _, historical_record = historical("contract" if name == "increment" else name)
                self.assertNotEqual(rec["finalized_local_block_state_root"],
                                    load(historical_record)["finalized_local_block_state_root"])
                save("p06_" + name, {"fixture": fixture, "selected_context": ctx, "input": p,
                                     "record": rec, "comparison": comparison, "reference":
                                     {"method": "Complete-state trie from independent arithmetic and full values",
                                      "all_initial_slots": start, "all_final_slots": end, "balances": {
                                          hx(a): n for a, n in START_BALANCES.items()},
                                      "signed_gas_price": price, "expected_gas": gas, "expected_status": status,
                                      "shared": ["Keccak", "RLP", "HexaryTrie", "eth-keys signing/validation"]}})

    def test_word_wrap_and_dirty_storage(self):
        # Cold clear, then warm dirty reset to the original. No net writes.
        restored = execute(bytes.fromhex("6000600055600760005500"), {0: 7}, 100000)
        wrapped = execute(bytes.fromhex("60005460010160005500"), {0: (1 << 256)-1}, 100000)
        self.assertEqual((restored.refund_counter, restored.gas_used, restored.committed), (2800, 23312, ()))
        self.assertEqual(wrapped.committed, ((0, (1 << 256)-1, 0),))
        save("p06_interpreter_word_and_dirty", {"dirty_trace": restored.trace, "wrap_trace": wrapped.trace})

    def test_comparison_controls(self):
        f, c, r = historical("contract")
        rec, ctx, retained = load(r), load(c), load(f)
        child = retained["child"]
        from contract_context import open_package

        _, tx = open_package(encoded(prepare(f, ctx)), digest(c))
        state = authenticate_state(raw(child["header"]["stateRoot"]), child["witnesses"], ctx, tx, child=True)
        receipt = receipt_evidence(retained, tx, ctx)
        for name, outcome, field in (
            ("child_root", compare_values(rec, state, receipt, hx(bytes(32))), "finalized_state_root_equal"),
            ("storage", compare_values(rec, replace(state, slots={0: 99}), receipt,
                                       child["header"]["stateRoot"]), "storage_value_or_absence_equal"),
        ):
            result = outcome["checks"][field]
            self.assertFalse(all(result.values()) if isinstance(result, dict) else result)
            self.assertEqual(outcome["disposition"], "MISMATCH")
            save("p07_" + name, {"scope": "comparison predicate after evidence authentication",
                                  "original_sha256": digest(r), "outcome": outcome})
        for name, key, value, reason in [
            ("receipt_status", "status", "0x0", "RECEIPT_ROOT_MISMATCH"),
            ("receipt_gas", "gasUsed", "0x5208", "SINGLE_TRANSACTION_RECEIPT_GAS_INCONSISTENT"),
        ]:
            tampered = deepcopy(retained)
            tampered["receipt"][key] = value
            self.reject("p07_" + name, reason, lambda: receipt_evidence(tampered, tx, ctx), tampered["receipt"])
        p = EVIDENCE / "p07_modified_record.bin"
        p.write_bytes(r + b" ")
        self.reject("p07_modified_record", "RECORD_DIGEST_MISMATCH",
                    lambda: load_pinned(p, digest(r), identity()), {"modified_record_sha256": digest(p.read_bytes())})
        self.assertEqual(r, (HISTORY / "contract/computed.json").read_bytes())


if __name__ == "__main__":
    unittest.main()
