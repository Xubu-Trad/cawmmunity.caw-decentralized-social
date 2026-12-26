"""Historical fixture preparation. Context selection remains a reviewer responsibility."""
from dataclasses import dataclass
import hashlib

import rlp
from trie import HexaryTrie

from common import (EMPTY_OMMERS, EMPTY_TRIE, digest, digest_text, encoded, fields, hx, keccak,
                    load, quantity, raw, require, uint)
from transition import signed_legacy

PROFILE = "anvil-1.8.1-unforked-ethereum-london/1"
FINALIZATION = "anvil-v1.8.1-london-single-transaction-no-extra-state-actions/1"
FOUNDRY_SOURCE = "982849d3140c01fd3b72905759581a132df7aa98"
EXECUTION_COMMIT = "d047704b19898dfa3f13e87bf8e7ac4a92c99f6c"
EXECUTION_TREE = "123f062e3ab729e50e784b6952f7bf72dc8add3e"
BASE_COMMIT = "d7259a54141e2304ac82e6a30420c99c2097cff9"
BASE_TREE = "415af78fa74f812bbe12cae627383f4ebc609bb3"
FIXTURE_PATH = "experiments/signed-transfer-fixture/fixture.json"
BLOCK_GAS_LIMIT = 30_000_000
HEADER_FIELDS = ("parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom "
                 "difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas")
HEADER_META = "hash totalDifficulty size uncles transactions"


@dataclass(frozen=True)
class Selection:
    fixture_sha256: str
    fixture_git_blob: str
    parent_hash: str
    child_hash: str
    parent_root: str
    transaction_hash: str


HISTORICAL = Selection(
    "011869ece7b3e53de45a95cbd182abf4a71c539762f3f8c3281634454128b656",
    "1b2812672d08c28651c9599ebc8c60b9e1210e33",
    "0xe64eed55c3ec7ea426683402d423120c5a34f24e310ee53c4a6b557c1409e1a9",
    "0xabd96e9069b8f247c1be8540c72761a23e8ca2f5f92066ed4d0c1eeef4f93472",
    "0xcea8a7f1f737673bc28588025889d41c58975b2bafedc89d106fb7897845301c",
    "0x4218b46b7d75566cbea385c116364b8c4a1c4962d0b8eb07f6314f8194e8f4a5",
)


def git_blob(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def header_hash(h):
    fields(h, HEADER_FIELDS + " " + HEADER_META, "UNSUPPORTED_HEADER_FIELDS")
    fixed_widths = (32, 32, 20, 32, 32, 32, 256)
    parts = [raw(h[k], n) for k, n in zip(HEADER_FIELDS.split(), fixed_widths)]
    parts += [quantity(h[k], 256 if k == "difficulty" else 64)
              for k in "difficulty number gasLimit gasUsed timestamp".split()]
    parts += [raw(h["extraData"], maximum=32), raw(h["mixHash"], 32), raw(h["nonce"], 8),
              quantity(h["baseFeePerGas"])]
    raw(h["hash"], 32)
    quantity(h["totalDifficulty"])
    quantity(h["size"], 64)
    return hx(keccak(rlp.encode(parts)))


def body_commitment(h, bodies):
    require(type(h["transactions"]) is list and len(h["transactions"]) == len(bodies),
            "TRANSACTION_COUNT")
    require(h["transactions"] == [hx(keccak(body)) for body in bodies], "TRANSACTION_ORDER")
    trie = HexaryTrie({})
    for index, body in enumerate(bodies):
        trie[rlp.encode(index)] = body
    require(raw(h["transactionsRoot"], 32) == trie.root_hash, "TRANSACTION_BODY_COMMITMENT")


def london_base_fee(parent):
    base = quantity(parent["baseFeePerGas"])
    target = quantity(parent["gasLimit"], 64) // 2
    require(target > 0, "INVALID_PARENT_GAS_TARGET")
    gas = quantity(parent["gasUsed"], 64)
    if gas == target:
        return base
    change = base * abs(gas - target) // target // 8
    return base + max(1, change) if gas > target else base - change


def _validated_context(data, selection):
    require(digest(data) == selection.fixture_sha256 and git_blob(data) == selection.fixture_git_blob,
            "FIXTURE_IDENTITY_MISMATCH")
    f = load(data)
    fields(f, "schema status rawTransaction transactionHash accounts localOnly publicChainAuthenticated "
              "parent child receipt rawCaptureSha256", "FIXTURE_FIELDS")
    require(f["schema"] == "caw-signed-transfer-capture/1" and f["status"] == "captured" and
            f["localOnly"] is True and f["publicChainAuthenticated"] is False, "UNSUPPORTED_FIXTURE")
    digest_text(f["rawCaptureSha256"])
    for state in ("parent", "child"):
        fields(f[state], "header witnesses", "FIXTURE_STATE_FIELDS")
    parent = f["parent"]["header"]
    child = f["child"]["header"]
    require(header_hash(parent) == parent["hash"] == selection.parent_hash, "PARENT_HEADER_IDENTITY")
    require(header_hash(child) == child["hash"] == selection.child_hash, "CHILD_HEADER_IDENTITY")
    require(parent["stateRoot"] == selection.parent_root, "PARENT_ROOT_IDENTITY")
    require(child["parentHash"] == parent["hash"], "PARENT_CHILD_LINKAGE")
    require(quantity(child["number"], 64) == quantity(parent["number"], 64) + 1, "BLOCK_NUMBER")
    wire = raw(f["rawTransaction"], maximum=1024)
    tx = signed_legacy(wire)
    require(hx(tx.hash) == f["transactionHash"] == selection.transaction_hash, "TRANSACTION_IDENTITY")
    body_commitment(parent, [])
    body_commitment(child, [wire])
    require(type(f["accounts"]) is list and f["accounts"] == [hx(tx.sender), hx(tx.recipient), child["miner"]],
            "FIXTURE_PARTICIPANTS")
    for h in (parent, child):
        require(h["uncles"] == [] and raw(h["sha3Uncles"], 32) == EMPTY_OMMERS and
                quantity(h["difficulty"]) == quantity(h["totalDifficulty"]) == 0 and
                raw(h["nonce"], 8) == bytes(8) and h["extraData"] == "0x" and
                quantity(h["gasLimit"], 64) == BLOCK_GAS_LIMIT, "UNSUPPORTED_FINALIZATION_CONTEXT")
    require(quantity(parent["gasUsed"], 64) == 0 and raw(parent["receiptsRoot"], 32) == EMPTY_TRIE
            and raw(parent["logsBloom"], 256) == bytes(256), "UNSUPPORTED_PARENT_BLOCK")
    require(quantity(child["gasUsed"], 64) <= BLOCK_GAS_LIMIT and
            quantity(child["timestamp"], 64) >= quantity(parent["timestamp"], 64), "CHILD_BLOCK_CONTEXT")
    base = london_base_fee(parent)
    require(base == quantity(child["baseFeePerGas"]), "BASE_FEE_PROGRESSION")
    context = {
        "schema": "oi09-transfer-context/1",
        "fixture_path": FIXTURE_PATH,
        "fixture_sha256": selection.fixture_sha256,
        "fixture_git_blob": selection.fixture_git_blob,
        "execution_commit": EXECUTION_COMMIT,
        "execution_tree": EXECUTION_TREE,
        "contribution_base_commit": BASE_COMMIT,
        "contribution_base_tree": BASE_TREE,
        "parent_header_hash": parent["hash"],
        "parent_state_root": parent["stateRoot"],
        "child_header_hash": child["hash"],
        "transaction_hash": hx(tx.hash),
        "transaction_index": 0,
        "transaction_count": 1,
        "chain_id": tx.chain_id,
        "profile": PROFILE,
        "fee_recipient": child["miner"],
        "base_fee": base,
        "block_gas_limit": BLOCK_GAS_LIMIT,
        "finalization_policy": FINALIZATION,
        "finalization_source_commit": FOUNDRY_SOURCE,
    }
    return f, tx, context


def prepare(data, selection=HISTORICAL):
    fixture, _, context = _validated_context(data, selection)
    return {"schema": "oi09-transfer-computation-input/1", "context": context,
            "context_sha256": digest(encoded(context)), "raw_signed_transaction": fixture["rawTransaction"],
            "parent_witnesses": fixture["parent"]["witnesses"]}


def check_package(package, trusted_pin):
    fields(package, "schema context context_sha256 raw_signed_transaction parent_witnesses", "PACKAGE_FIELDS")
    require(package["schema"] == "oi09-transfer-computation-input/1", "PACKAGE_SCHEMA")
    ctx = package["context"]
    fields(ctx, "schema fixture_path fixture_sha256 fixture_git_blob execution_commit execution_tree "
           "contribution_base_commit contribution_base_tree parent_header_hash parent_state_root "
           "child_header_hash transaction_hash transaction_index transaction_count chain_id profile "
           "fee_recipient base_fee block_gas_limit finalization_policy finalization_source_commit",
           "CONTEXT_FIELDS")
    commitment = digest(encoded(ctx))
    require(commitment == digest_text(package["context_sha256"]), "CONTEXT_SELF_DIGEST_MISMATCH")
    require(commitment == digest_text(trusted_pin), "CONTEXT_PIN_MISMATCH")
    require((ctx["schema"], ctx["fixture_path"], ctx["execution_commit"], ctx["execution_tree"],
             ctx["contribution_base_commit"], ctx["contribution_base_tree"]) ==
            ("oi09-transfer-context/1", FIXTURE_PATH, EXECUTION_COMMIT, EXECUTION_TREE, BASE_COMMIT, BASE_TREE),
            "UNSUPPORTED_SOURCE_CONTEXT")
    require(ctx["profile"] == PROFILE and ctx["finalization_policy"] == FINALIZATION and
            ctx["finalization_source_commit"] == FOUNDRY_SOURCE, "UNSUPPORTED_FINALIZATION_POLICY")
    require(uint(ctx["transaction_index"], 64) == 0 and uint(ctx["transaction_count"], 64) == 1 and
            uint(ctx["chain_id"], 64) == 31337 and uint(ctx["block_gas_limit"], 64) == BLOCK_GAS_LIMIT,
            "UNSUPPORTED_BLOCK_PROFILE")
    uint(ctx["base_fee"])
    digest_text(ctx["fixture_sha256"])
    require(type(ctx["fixture_git_blob"]) is str and len(ctx["fixture_git_blob"]) == 40, "GIT_BLOB_ENCODING")
    raw("0x" + ctx["fixture_git_blob"], 20)
    for key in ("parent_header_hash", "parent_state_root", "child_header_hash", "transaction_hash"):
        raw(ctx[key], 32)
    raw(ctx["fee_recipient"], 20)
    return ctx, signed_legacy(raw(package["raw_signed_transaction"]))


def source_identity(ctx):
    return {k: ctx[k] for k in ("fixture_path", "fixture_sha256", "fixture_git_blob", "execution_commit",
                               "execution_tree", "contribution_base_commit", "contribution_base_tree")}
