"""Selected contract-fixture projection, using the R-02B header and body primitives."""
from common import (EMPTY_OMMERS, EMPTY_TRIE, digest, digest_text, encoded, fields, hx, load,
                    quantity, raw, require, uint)
from context import (BASE_COMMIT, BASE_TREE, BLOCK_GAS_LIMIT, EXECUTION_COMMIT, EXECUTION_TREE,
                     FINALIZATION, FOUNDRY_SOURCE, PROFILE, body_commitment, git_blob, header_hash,
                     london_base_fee)
from transition import signed_legacy

CONTEXT_SCHEMA = "oi09-contract-context/1"
INPUT_SCHEMA = "oi09-contract-computation-input/1"
CONTEXT_FIELDS = ("schema fixture_path fixture_sha256 fixture_git_blob capture_schema execution_commit "
                  "execution_tree contribution_base_commit contribution_base_tree parent_header_hash "
                  "parent_state_root child_header_hash transaction_hash transaction_index transaction_count "
                  "chain_id profile fee_recipient base_fee block_gas_limit finalization_policy "
                  "finalization_source_commit contract_address contract_code_hash storage_slots")
CAPTURES = {f"caw-signed-{case}-capture/1" for case in ("contract", "revert", "clear", "cap")}


def validate_context(c):
    fields(c, CONTEXT_FIELDS, "CONTRACT_CONTEXT_FIELDS")
    require((c["schema"], c["execution_commit"], c["execution_tree"], c["contribution_base_commit"],
             c["contribution_base_tree"]) == (CONTEXT_SCHEMA, EXECUTION_COMMIT, EXECUTION_TREE,
                                              BASE_COMMIT, BASE_TREE), "UNSUPPORTED_SOURCE")
    require(c["profile"] == PROFILE and c["finalization_policy"] == FINALIZATION and
            c["finalization_source_commit"] == FOUNDRY_SOURCE, "UNSUPPORTED_FINALIZATION_POLICY")
    require(type(c["fixture_path"]) is str and 0 < len(c["fixture_path"]) < 256 and
            type(c["capture_schema"]) is str and c["capture_schema"] in CAPTURES,
            "CONTRACT_FIXTURE_IDENTITY")
    digest_text(c["fixture_sha256"])
    require(type(c["fixture_git_blob"]) is str, "GIT_BLOB_ENCODING")
    raw("0x" + c["fixture_git_blob"], 20)
    require((uint(c["transaction_count"], 64), uint(c["transaction_index"], 64),
             uint(c["chain_id"], 64), uint(c["block_gas_limit"], 64)) == (1, 0, 31337, BLOCK_GAS_LIMIT),
            "UNSUPPORTED_BLOCK_PROFILE")
    uint(c["base_fee"])
    for key in ("parent_header_hash", "parent_state_root", "child_header_hash", "transaction_hash",
                "contract_code_hash"):
        raw(c[key], 32)
    raw(c["fee_recipient"], 20)
    raw(c["contract_address"], 20)
    slots = c["storage_slots"]
    require(type(slots) is list and 1 <= len(slots) <= 8, "STORAGE_SLOT_COUNT")
    keys = [raw(slot, 32) for slot in slots]
    require(keys == sorted(set(keys)), "STORAGE_SLOT_ORDER")


def participants(context, tx):
    sender, contract, beneficiary = tx.sender, tx.recipient, raw(context["fee_recipient"], 20)
    require(hx(tx.hash) == context["transaction_hash"] and tx.chain_id == context["chain_id"] and
            hx(contract) == context["contract_address"], "CONTRACT_TRANSACTION_BINDING")
    require(tx.data == b"" and tx.value == 0, "UNSUPPORTED_CONTRACT_VALUE_OR_CALLDATA")
    require(len({sender, contract, beneficiary}) == 3, "ACCOUNT_ALIASING")
    require(not 1 <= int.from_bytes(contract) <= 9, "PRECOMPILE_RECIPIENT")
    return sender, contract, beneficiary


def prepare(data, selected):
    validate_context(selected)
    require((digest(data), git_blob(data)) == (selected["fixture_sha256"], selected["fixture_git_blob"]),
            "FIXTURE_IDENTITY_MISMATCH")
    f = load(data)
    fields(f, "schema status rawTransaction transactionHash accounts localOnly publicChainAuthenticated "
              "parent child receipt rawCaptureSha256", "FIXTURE_FIELDS")
    require(f["schema"] == selected["capture_schema"] and f["status"] == "captured" and
            f["localOnly"] is True and f["publicChainAuthenticated"] is False, "UNSUPPORTED_CAPTURE")
    digest_text(f["rawCaptureSha256"])
    for tag in ("parent", "child"):
        fields(f[tag], "header witnesses", "FIXTURE_STATE_FIELDS")
    parent, child = f["parent"]["header"], f["child"]["header"]
    require(header_hash(parent) == parent["hash"] == selected["parent_header_hash"], "PARENT_HEADER_IDENTITY")
    require(header_hash(child) == child["hash"] == selected["child_header_hash"], "CHILD_HEADER_IDENTITY")
    require(parent["stateRoot"] == selected["parent_state_root"] and child["parentHash"] == parent["hash"],
            "PARENT_ROOT_OR_LINKAGE")
    require(quantity(child["number"], 64) == quantity(parent["number"], 64) + 1 and
            quantity(child["timestamp"], 64) >= quantity(parent["timestamp"], 64), "BLOCK_SEQUENCE")
    for h in (parent, child):
        require(h["uncles"] == [] and raw(h["sha3Uncles"], 32) == EMPTY_OMMERS and
                quantity(h["difficulty"]) == quantity(h["totalDifficulty"]) == 0 and
                raw(h["nonce"], 8) == bytes(8) and h["extraData"] == "0x" and
                quantity(h["gasLimit"], 64) == BLOCK_GAS_LIMIT, "UNSUPPORTED_FINALIZATION_CONTEXT")
    require(quantity(parent["gasUsed"], 64) == 0 and raw(parent["receiptsRoot"], 32) == EMPTY_TRIE and
            raw(parent["logsBloom"], 256) == bytes(256), "UNSUPPORTED_PARENT_BLOCK")
    require(quantity(child["gasUsed"], 64) <= BLOCK_GAS_LIMIT, "CHILD_BLOCK_GAS_LIMIT")
    require(london_base_fee(parent) == quantity(child["baseFeePerGas"]) == selected["base_fee"],
            "BASE_FEE_BINDING")
    require(child["miner"] == selected["fee_recipient"], "BENEFICIARY_BINDING")
    wire = raw(f["rawTransaction"])
    tx = signed_legacy(wire)
    require(f["transactionHash"] == hx(tx.hash), "FIXTURE_TX_HASH")
    require(f["accounts"] == list(map(hx, participants(selected, tx))), "FIXTURE_PARTICIPANTS")
    body_commitment(parent, [])
    body_commitment(child, [wire])
    from contract_commitment import authenticate_state

    authenticate_state(raw(selected["parent_state_root"], 32), f["parent"]["witnesses"], selected, tx)
    return {"schema": INPUT_SCHEMA, "context": selected, "context_sha256": digest(encoded(selected)),
            "raw_signed_transaction": hx(wire), "parent_witnesses": f["parent"]["witnesses"]}


def open_package(data, pin):
    pkg = load(data)
    fields(pkg, "schema context context_sha256 raw_signed_transaction parent_witnesses", "CONTRACT_INPUT_FIELDS")
    require(pkg["schema"] == INPUT_SCHEMA and encoded(pkg) == data, "CONTRACT_INPUT_ENCODING")
    selected = pkg["context"]
    actual = digest(encoded(selected))
    require(actual == digest_text(pkg["context_sha256"]), "CONTEXT_SELF_DIGEST_MISMATCH")
    require(actual == digest_text(pin), "CONTEXT_PIN_MISMATCH")
    validate_context(selected)
    tx = signed_legacy(raw(pkg["raw_signed_transaction"]))
    participants(selected, tx)
    return pkg, tx
