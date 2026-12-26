"""Historical regression plus programmatically signed synthetic boundary controls."""
from copy import deepcopy
from dataclasses import replace
from pathlib import Path
import os
import unittest

from eth_keys import keys
import rlp
from trie import HexaryTrie

from commitment import authenticate, commit
from common import EMPTY_CODE, EMPTY_OMMERS, EMPTY_TRIE, Rejected, digest, encoded, hx, keccak, load, raw
from comparison import compare, compare_values, load_pinned_record, receipt_evidence
from context import (BLOCK_GAS_LIMIT, HISTORICAL, Selection, _validated_context, git_blob,
                     header_hash, prepare)
from transition import derive, signed_legacy
from verifier import compute, identity

# Known disposable test signer, intentionally derivable from a public label.
KEY = keys.PrivateKey(keccak(b"OI-09 R-02B disposable public test signing material v1"))
SENDER = KEY.public_key.to_canonical_address()
TO = bytes.fromhex("42" * 20)
BENEFICIARY = bytes.fromhex("55" * 20)
EXTRA = bytes.fromhex("a9" * 20)
INITIAL = (2_000_000_000_000_000, 40_000_100, 50_000_200, 80_000_000)
VALUE = 54321
PRICE = 2_000_000_000
BASE = 875_000_000
SYNTHETIC_GAS_LIMIT = 27000
EVIDENCE = Path(os.environ["OI09_CASE_OUTPUT"])
EVIDENCE.mkdir(exist_ok=True, parents=True)
HISTORICAL_FIXTURE = Path(os.environ["OI09_HISTORICAL_FIXTURE"])


def save(name, value):
    (EVIDENCE / (name + ".json")).write_bytes(encoded(value))


def sign(*, to=TO, nonce=0, value=VALUE, price=PRICE, gas=SYNTHETIC_GAS_LIMIT, data=b""):
    fields = [nonce, price, gas, to, value, data]
    sig = KEY.sign_msg_hash(keccak(rlp.encode(fields + [31337, 0, 0])))
    return rlp.encode(fields + [2 * 31337 + 35 + sig.v, sig.r, sig.s])


def state(values):
    """Dense reference inserts all four accounts from raw starting state."""
    trie = HexaryTrie({})
    for address, (nonce, balance, code) in values.items():
        trie[keccak(address)] = rlp.encode([nonce, balance, EMPTY_TRIE, keccak(code)])
    return trie


def witnesses(trie, values, participants):
    rows = []
    for address in participants:
        nonce, balance, code = values[address]
        key = keccak(address)
        rows.append({"code": hx(code), "proof": {"address": hx(address), "nonce": hex(nonce),
                     "balance": hex(balance), "storageHash": hx(EMPTY_TRIE), "codeHash": hx(keccak(code)),
                     "accountProof": [hx(rlp.encode(n)) for n in trie.get_proof(key)], "storageProof": []}})
    return rows


def header(*, parent=bytes(32), number=1, state_root, tx=None, receipt_root=EMPTY_TRIE, gas_used=0):
    body = HexaryTrie({})
    if tx is not None:
        body[rlp.encode(0)] = tx
    h = {"hash": hx(bytes(32)), "parentHash": hx(parent), "miner": hx(BENEFICIARY),
         "stateRoot": hx(state_root), "transactionsRoot": hx(body.root_hash),
         "receiptsRoot": hx(receipt_root), "sha3Uncles": hx(EMPTY_OMMERS),
         "logsBloom": hx(bytes(256)), "difficulty": "0x0", "nonce": hx(bytes(8)),
         "number": hex(number), "gasLimit": hex(BLOCK_GAS_LIMIT), "gasUsed": hex(gas_used),
         "timestamp": hex(2300000000 + number), "extraData": "0x", "mixHash": hx(bytes(32)),
         "baseFeePerGas": hex(1_000_000_000 if number == 1 else BASE), "totalDifficulty": "0x0",
         "size": "0x0", "uncles": [], "transactions": [] if tx is None else [hx(keccak(tx))]}
    h["hash"] = header_hash(h)
    return h


def synthetic():
    participants = (SENDER, TO, BENEFICIARY)
    before = dict(zip((*participants, EXTRA), ((0, balance, b"") for balance in INITIAL)))
    gas = 21000
    tx = sign()
    after = dict(zip((*participants, EXTRA), [
        (1, INITIAL[0] - VALUE - gas * PRICE, b""), (0, INITIAL[1] + VALUE, b""),
        (0, INITIAL[2] + gas * (PRICE - BASE), b""), before[EXTRA]]))
    parent_trie, child_trie = state(before), state(after)
    parent_h = header(state_root=parent_trie.root_hash)
    receipts = HexaryTrie({})
    receipts[rlp.encode(0)] = rlp.encode([1, gas, bytes(256), []])
    child_h = header(parent=raw(parent_h["hash"]), number=2, state_root=child_trie.root_hash,
                     tx=tx, receipt_root=receipts.root_hash, gas_used=gas)
    receipt = {"type": "0x0", "status": "0x1", "cumulativeGasUsed": hex(gas), "gasUsed": hex(gas),
               "logs": [], "logsBloom": hx(bytes(256)), "transactionHash": hx(keccak(tx)),
               "transactionIndex": "0x0", "blockHash": child_h["hash"], "blockNumber": child_h["number"],
               "effectiveGasPrice": hex(PRICE), "blobGasPrice": "0x0", "from": hx(SENDER), "to": hx(TO),
               "contractAddress": None, "blockTimestamp": int(child_h["timestamp"], 16)}
    return {"schema": "caw-signed-transfer-capture/1", "status": "captured", "rawTransaction": hx(tx),
            "transactionHash": hx(keccak(tx)), "accounts": list(map(hx, participants)), "localOnly": True,
            "publicChainAuthenticated": False, "parent": {"header": parent_h,
            "witnesses": witnesses(parent_trie, before, participants)},
            "child": {"header": child_h, "witnesses": witnesses(child_trie, after, participants)},
            "receipt": receipt, "rawCaptureSha256": "0" * 64}


def selection(fixture):
    data = encoded(fixture)
    h, child = fixture["parent"]["header"], fixture["child"]["header"]
    return Selection(digest(data), git_blob(data), h["hash"], child["hash"], h["stateRoot"],
                     fixture["transactionHash"])


class Controls(unittest.TestCase):
    def setUp(self):
        self.fixture = synthetic()
        self.sel = selection(self.fixture)
        self.package = prepare(encoded(self.fixture), self.sel)
        self.context = self.package["context"]
        self.pin = self.package["context_sha256"]
        self.tx = signed_legacy(raw(self.package["raw_signed_transaction"]))
        self.root = raw(self.context["parent_state_root"])
        self.witnesses = self.package["parent_witnesses"]
        self.accounts, _ = authenticate(self.root, self.witnesses)

    def reject(self, label, code, action, mutation):
        try:
            action()
        except (ValueError, OSError, rlp.exceptions.DecodingError) as exc:
            self.assertIn(code, str(exc))
            save(label, {"input": mutation, "observed": str(exc), "disposition": "REJECTED"})
        else:
            self.fail(f"{label} did not reject")

    def test_p01_historical(self):
        f = HISTORICAL_FIXTURE.read_bytes()
        p = prepare(f)
        known_pin = os.environ["OI09_HISTORICAL_CONTEXT_PIN"]
        r = compute(encoded(p), known_pin)
        self.assertEqual(r, compute(encoded(p), known_pin))
        out = compare(r, digest(encoded(r)), f)
        self.assertEqual(out["disposition"], "MATCH")
        self.assertTrue(out["receipt_root_verified"])
        self.assertEqual(r["fees"]["gas_used"], 21000)
        self.assertEqual(r["commitment"]["parent_trie"]["opaque"], [])

    def test_p02_pinned_context(self):
        cases = {"parent_header_hash": hx(bytes(32)), "child_header_hash": hx(bytes(32)),
                 "base_fee": BASE + 1, "fee_recipient": hx(EXTRA), "chain_id": 1,
                 "finalization_policy": "mainnet-london-pow"}
        self.assertLess(cases["base_fee"], self.tx.gas_price)
        for name, value in cases.items():
            with self.subTest(name=name):
                p = deepcopy(self.package)
                p["context"][name] = value
                p["context_sha256"] = digest(encoded(p["context"]))
                self.reject("p02_pin_" + name, "CONTEXT_PIN_MISMATCH",
                            lambda: compute(encoded(p), self.pin), {"pinned": self.pin, "package": p})
        p = deepcopy(self.package)
        p["context"]["finalization_policy"] = "custom-reward"
        p["context_sha256"] = digest(encoded(p["context"]))
        self.reject("p02_unsupported_policy_selected", "UNSUPPORTED_FINALIZATION_POLICY",
                    lambda: compute(encoded(p), p["context_sha256"]), p)

    def test_p02_preparation_validation(self):
        cases = [
            ("parent_pin", None, None, "PARENT_HEADER_IDENTITY"),
            ("child_pin", None, None, "CHILD_HEADER_IDENTITY"),
            ("parent_link", "parentHash", hx(bytes(32)), "PARENT_CHILD_LINKAGE"),
            ("body_root", "transactionsRoot", hx(bytes(32)), "TRANSACTION_BODY_COMMITMENT"),
            ("body_count", "transactions", [], "TRANSACTION_COUNT"),
            ("base_fee", "baseFeePerGas", hex(BASE + 1), "BASE_FEE_PROGRESSION"),
            ("gas_context", "gasLimit", hex(BLOCK_GAS_LIMIT + 1), "UNSUPPORTED_FINALIZATION_CONTEXT"),
        ]
        for name, key, value, code in cases:
            with self.subTest(name=name):
                f = deepcopy(self.fixture)
                if key:
                    h = f["child"]["header"]
                    h[key] = value
                    h["hash"] = header_hash(h)
                sel = selection(f)
                if name == "parent_pin":
                    sel = replace(sel, parent_hash=hx(bytes(32)))
                if name == "child_pin":
                    sel = replace(sel, child_hash=hx(bytes(32)))
                self.reject("p02_header_" + name, code, lambda: prepare(encoded(f), sel),
                            {"fixture": f, "selection": vars(sel)})

    def test_p02_strict_encoding(self):
        value = b'{"schema":"a","schema":"a"}'
        self.reject("p02_duplicate_json", "DUPLICATE_JSON_KEY", lambda: compute(value, self.pin), hx(value))
        p = deepcopy(self.package)
        p["expected_child_root"] = self.fixture["child"]["header"]["stateRoot"]
        self.reject("p02_unexpected_outcome_input", "PACKAGE_FIELDS", lambda: compute(encoded(p), self.pin), p)
        f = deepcopy(self.fixture)
        f["child"]["header"]["baseFeePerGas"] = "0x0342770c0"
        self.reject("p02_noncanonical_rpc_quantity", "QUANTITY_ENCODING",
                    lambda: prepare(encoded(f), selection(f)), f)

    def test_p03_crypto_encoding(self):
        good = rlp.decode(sign())
        torn = good[:]
        torn[7] = b""
        high = good[:]
        high[8] = (keys.Signature(vrs=(0, 1, 1)).s + (1 << 255)).to_bytes(32)
        noncanonical = good[:]
        noncanonical[0] = b"\0"
        foreign = good[:]
        foreign[6] = b"\x25"  # EIP-155 chain 1
        cases = [("signature", "SIGNATURE_RANGE", rlp.encode(torn)),
                 ("high_s", "SIGNATURE_RANGE", rlp.encode(high)),
                 ("nonce_encoding", "NONCANONICAL_INTEGER", rlp.encode(noncanonical)),
                 ("typed", "UNSUPPORTED_TRANSACTION_TYPE", b"\x02" + sign()),
                 ("chain_binding", "CHAIN_ID_MISMATCH", rlp.encode(foreign)),
                 ("creation", "UNSUPPORTED_RECIPIENT_LENGTH_OR_CREATION", sign(to=b""))]
        for label, error, wire in cases:
            with self.subTest(label=label):
                self.reject("p03_" + label, error, lambda: signed_legacy(wire), hx(wire))

    def test_p03_signed_semantics(self):
        cases = [
            ("nonce", "NONCE_MISMATCH", {"nonce": 1}),
            ("upfront", "UPFRONT_FUNDS", {"gas": BLOCK_GAS_LIMIT}),
            ("gas", "GAS_LIMIT", {"gas": 20999}),
            ("contract", "UNSUPPORTED_CODE_OR_STORAGE", {}),
            ("precompile", "PRECOMPILE_RECIPIENT", {"to": (3).to_bytes(20)}),
            ("alias", "ACCOUNT_ALIASING", {"to": SENDER}),
            ("calldata", "UNSUPPORTED_CALLDATA", {"data": b"\x01"}),
        ]
        for label, error, args in cases:
            with self.subTest(label=label):
                wire = sign(**args)
                tx = signed_legacy(wire)
                self.assertEqual(tx.sender, SENDER)
                before = {address: (a.nonce, a.balance, b"") for address, a in self.accounts.items()}
                if label == "contract":
                    before[TO] = (0, INITIAL[1], b"\x00")
                if tx.recipient not in before:
                    before[tx.recipient] = before.pop(TO)
                trie = state(before)
                wit = witnesses(trie, before, before)
                accounts, _ = authenticate(trie.root_hash, wit)
                ctx = {**self.context, "parent_state_root": hx(trie.root_hash), "transaction_hash": hx(tx.hash)}
                self.reject("p03_" + label, error, lambda: derive(tx, ctx, accounts),
                            {"raw_signed_transaction": hx(wire), "context": ctx, "witnesses": wit})

    def test_p04_witness_mutations(self):
        for name, code in (("corrupt", "MISSING_PROOF_NODE"), ("missing", "MISSING_PROOF_NODE"),
                           ("root", "MISSING_PROOF_NODE"), ("metadata", "ACCOUNT_METADATA_MISMATCH"),
                           ("code", "CODE_HASH_MISMATCH"), ("duplicate", "DUPLICATE_ACCOUNT")):
            with self.subTest(name=name):
                w = deepcopy(self.witnesses)
                root = self.root
                proof = w[0]["proof"]
                if name == "corrupt":
                    original = raw(proof["accountProof"][-1])
                    proof["accountProof"][-1] = hx(original[:-1] + bytes([original[-1] ^ 1]))
                if name == "missing":
                    proof["accountProof"].pop()
                if name == "root":
                    root = bytes(32)
                if name == "metadata":
                    proof["balance"] = "0x1"
                if name == "code":
                    w[0]["code"] = "0x00"
                if name == "duplicate":
                    w[1] = deepcopy(w[0])
                self.reject("p04_witness_" + name, code, lambda: authenticate(root, w),
                            {"root": hx(root), "witnesses": w})

    def test_p04_delta_mutations(self):
        delta = derive(self.tx, self.context, self.accounts)
        ch = delta.changes[0]
        for attr, code in (("old", "DELTA_OLD_PREIMAGE_MISMATCH"), ("new", "UNAUTHORIZED_DELTA")):
            with self.subTest(attr=attr):
                account = getattr(ch, attr)
                altered = replace(account, balance=account.balance + 1)
                bad = replace(delta, changes=(replace(ch, **{attr: altered}), *delta.changes[1:]))
                self.reject("p04_delta_" + attr, code, lambda: commit(self.tx, self.context, self.witnesses, bad),
                            {"package": self.package, "field": attr, "address": hx(ch.address),
                             "original_rlp": hx(account.rlp_bytes()), "altered_rlp": hx(altered.rlp_bytes())})

    def test_p04_proof_metadata_shape(self):
        w = deepcopy(self.witnesses)
        w[0]["proof"]["accountProof"].reverse()
        self.reject("p04_proof_order", "PROOF_PATH_ORDER_OR_UNUSED_NODE", lambda: authenticate(self.root, w), w)

    def test_p05_pinned_child_receipt_and_root(self):
        rec = compute(encoded(self.package), self.pin)
        modified = deepcopy(self.fixture)
        modified["child"]["header"]["stateRoot"] = hx(bytes(32))
        self.reject("p05_wrong_root_full_fixture", "FIXTURE_IDENTITY_MISMATCH",
                    lambda: compare(rec, digest(encoded(rec)), encoded(modified), self.sel), modified)
        f, tx, ctx = _validated_context(encoded(self.fixture), self.sel)
        f["receipt"]["status"] = "0x0"
        self.reject("p05_changed_receipt_status", "RECEIPT_ROOT_MISMATCH",
                    lambda: receipt_evidence(f, tx, ctx), f["receipt"])

    def test_p05_comparison_mismatch(self):
        rec = compute(encoded(self.package), self.pin)
        f, tx, ctx = _validated_context(encoded(self.fixture), self.sel)
        accounts, _ = authenticate(raw(f["child"]["header"]["stateRoot"]), f["child"]["witnesses"])
        root = raw(f["child"]["header"]["stateRoot"])
        wrong = hx(bytes([root[0] ^ 1]) + root[1:])
        initial = encoded(rec)
        result = compare_values(rec, wrong, accounts, receipt_evidence(f, tx, ctx))
        self.assertEqual(result["disposition"], "MISMATCH")
        self.assertEqual(encoded(rec), initial)
        save("p05_incorrect_expected_root", {"mutation_stage": "comparison equality after verified child read",
             "wrong_target": wrong, "original_record_sha256": digest(initial), "output": result})
        # This record has a correct digest supplied separately, while its input identity is different.
        rec["input_sha256"] = "0" * 64
        self.reject("p05_different_input", "COMPUTATION_INPUT_BINDING",
                    lambda: compare(rec, digest(encoded(rec)), encoded(self.fixture), self.sel), rec)

    def test_p05_record_digest(self):
        rec = compute(encoded(self.package), self.pin)
        original = encoded(rec)
        p = EVIDENCE / "p05_input_record.json"
        p.write_bytes(original)
        self.reject("p05_wrong_digest", "RECORD_DIGEST_MISMATCH",
                    lambda: load_pinned_record(p, "0" * 64, identity()), {"provided_digest": "0" * 64})
        modified = EVIDENCE / "p05_modified_record.json"
        data = original + b" "
        modified.write_bytes(data)
        self.reject("p05_modified_bytes", "RECORD_DIGEST_MISMATCH",
                    lambda: load_pinned_record(modified, digest(original), identity()),
                    {"modified_record_sha256": digest(data), "provided_digest": digest(original)})
        self.assertEqual(p.read_bytes(), original)

    def test_p06_synthetic_positive_and_p04_opaque(self):
        rec = compute(encoded(self.package), self.pin)
        compared = compare(rec, digest(encoded(rec)), encoded(self.fixture), self.sel)
        self.assertEqual(compared["disposition"], "MATCH")
        self.assertTrue(rec["commitment"]["parent_trie"]["opaque"])
        self.assertEqual(rec["commitment"]["parent_trie"]["opaque"],
                         rec["commitment"]["updated_trie"]["opaque"])
        original = compute(encoded(prepare(HISTORICAL_FIXTURE.read_bytes(), HISTORICAL)),
                           os.environ["OI09_HISTORICAL_CONTEXT_PIN"])
        self.assertNotEqual(rec["finalized_local_block_state_root"], original["finalized_local_block_state_root"])
        save("p06_synthetic_fixture", self.fixture)
        save("p06_dense_reference", {"synthetic": True, "selection": vars(self.sel),
             "roots_from_full_state_construction": [self.sel.parent_root, self.fixture["child"]["header"]["stateRoot"]],
             "initial_balances": INITIAL, "transfer_value": VALUE, "extra_untouched_account": hx(EXTRA),
             "shared_dependencies": ["PyCryptodome Keccak", "rlp", "HexaryTrie", "eth-keys test signing"]})
        save("p06_synthetic_input", self.package)
        save("p06_synthetic_result", rec)
        save("p06_synthetic_comparison", compared)


if __name__ == "__main__":
    unittest.main()
