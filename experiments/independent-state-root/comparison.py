"""Read a pinned computation record before opening any expected outcome file."""
import rlp
from trie import HexaryTrie

from commitment import authenticate
from common import (bounded_read, digest, digest_text, encoded, fields, hx, keccak, load, quantity, raw,
                    require, uint)
from context import HISTORICAL, _validated_context, source_identity


def receipt_evidence(fixture, tx, ctx):
    child = fixture["child"]["header"]
    receipt = fixture["receipt"]
    fields(receipt, "type status cumulativeGasUsed logs logsBloom transactionHash transactionIndex "
           "blockHash blockNumber gasUsed effectiveGasPrice blobGasPrice from to contractAddress blockTimestamp",
           "RECEIPT_FIELDS")
    status = quantity(receipt["status"], 8)
    gas = quantity(receipt["cumulativeGasUsed"], 64)
    bloom = raw(receipt["logsBloom"], 256)
    require(receipt["type"] == "0x0" and status in (0, 1) and receipt["logs"] == [] and
            bloom == bytes(256) == raw(child["logsBloom"], 256), "UNSUPPORTED_RECEIPT")
    require((receipt["transactionHash"], receipt["transactionIndex"], receipt["blockHash"],
             receipt["blockNumber"], receipt["from"], receipt["to"], receipt["contractAddress"]) ==
            (ctx["transaction_hash"], "0x0", ctx["child_header_hash"], child["number"],
             hx(tx.sender), hx(tx.recipient), None), "RECEIPT_BINDING")
    require(gas == quantity(child["gasUsed"], 64) == quantity(receipt["gasUsed"], 64),
            "SINGLE_TRANSACTION_RECEIPT_GAS_INCONSISTENT")
    require(uint(receipt["blockTimestamp"], 64) == quantity(child["timestamp"], 64),
            "RECEIPT_TIMESTAMP_METADATA")
    quantity(receipt["blobGasPrice"])
    trie = HexaryTrie({})
    trie[rlp.encode(0)] = rlp.encode([status, gas, bloom, []])
    require(trie.root_hash == raw(child["receiptsRoot"], 32), "RECEIPT_ROOT_MISMATCH")
    return {"status": status, "gas_used": gas, "root": hx(trie.root_hash),
            "effective_gas_price_metadata": quantity(receipt["effectiveGasPrice"])}


def load_pinned_record(record_path, expected_record_digest, identity):
    result_bytes = bounded_read(record_path)
    actual = digest(result_bytes)
    require(actual == digest_text(expected_record_digest), "RECORD_DIGEST_MISMATCH")
    result = load(result_bytes)
    fields(result, "schema verifier source_and_fixture input_sha256 context_sha256 context transaction "
           "fees commitment finalized_local_block_state_root finalization limitations", "RECORD_FIELDS")
    require(result["schema"] == "oi09-transfer-computation-record/1" and result["verifier"] == identity
            and encoded(result) == result_bytes, "RECORD_IDENTITY")
    return result, actual


def compare_values(result, expected_root, expected_accounts, receipt):
    actual = result["finalized_local_block_state_root"]
    raw(actual, 32)
    raw(expected_root, 32)
    commitment = result["commitment"]
    fields(commitment, "parent_root transaction_post_state_root changed_accounts parent_trie updated_trie",
           "COMMITMENT_RECORD_FIELDS")
    require(actual == commitment["transaction_post_state_root"], "FINALIZATION_RECORD_MISMATCH")
    rows = commitment["changed_accounts"]
    require(type(rows) is list and len(rows) == 3, "COMPUTATION_ACCOUNT_COUNT")
    observed = {}
    for row in rows:
        fields(row, "address secure_key old_rlp new_rlp old_nonce new_nonce old_balance new_balance "
               "storage_root code_hash", "COMPUTATION_ACCOUNT_FIELDS")
        address = raw(row["address"], 20)
        require(address not in observed and raw(row["secure_key"], 32) == keccak(address),
                "COMPUTATION_ACCOUNT_BINDING")
        observed[address] = raw(row["new_rlp"])
    require(set(observed) == set(expected_accounts), "CHILD_PARTICIPANTS_MISMATCH")
    changes = {hx(addr): observed[addr] == account.rlp_bytes() for addr, account in expected_accounts.items()}
    fees = result["fees"]
    fields(fees, "gas_used effective_gas_price total_fee base_fee_burn beneficiary_tip", "FEE_RECORD_FIELDS")
    tx = result["transaction"]
    fields(tx, "hash chain_id sender recipient nonce gas_limit value outcome_status", "TRANSACTION_RECORD_FIELDS")
    checks = {"state_root_equal": actual == expected_root,
              "account_rlp_equals": changes, "gas_equal": uint(fees["gas_used"], 64) == receipt["gas_used"],
              "status_equal": uint(tx["outcome_status"], 8) == receipt["status"],
              "effective_price_metadata_equal": uint(fees["effective_gas_price"]) ==
              receipt["effective_gas_price_metadata"]}
    equal = all([checks["state_root_equal"], all(changes.values()), checks["gas_equal"], checks["status_equal"],
                 checks["effective_price_metadata_equal"]])
    return {"disposition": "MATCH" if equal else "MISMATCH",
            "computed_finalized_root": actual, "retained_child_root": expected_root, "checks": checks}


def compare(result, record_digest, fixture_bytes, selection=HISTORICAL):
    fixture, tx, ctx = _validated_context(fixture_bytes, selection)
    project = {"schema": "oi09-transfer-computation-input/1", "context": ctx,
               "context_sha256": digest(encoded(ctx)), "raw_signed_transaction": fixture["rawTransaction"],
               "parent_witnesses": fixture["parent"]["witnesses"]}
    require(result["context"] == ctx and result["context_sha256"] == project["context_sha256"] and
            result["input_sha256"] == digest(encoded(project)), "COMPUTATION_INPUT_BINDING")
    require(result["source_and_fixture"] == source_identity(ctx) and
            result["commitment"].get("parent_root") == ctx["parent_state_root"] and
            result["transaction"].get("hash") == ctx["transaction_hash"] and
            result["transaction"].get("sender") == hx(tx.sender) and
            result["transaction"].get("recipient") == hx(tx.recipient) and
            result["transaction"].get("chain_id") == tx.chain_id and
            result["finalization"] == {"policy": ctx["finalization_policy"], "actions": []},
            "COMPUTATION_IDENTITY_BINDING")
    child = fixture["child"]
    child_root = child["header"]["stateRoot"]
    child_accounts, _ = authenticate(raw(child_root, 32), child["witnesses"])
    receipt = receipt_evidence(fixture, tx, ctx)
    return {"schema": "oi09-transfer-comparison-record/1", "computation_record_sha256": record_digest,
            "fixture_sha256": ctx["fixture_sha256"], "child_header_hash": ctx["child_header_hash"],
            "receipt_root_verified": True, "receipt": receipt,
            **compare_values(result, child_root, child_accounts, receipt)}
