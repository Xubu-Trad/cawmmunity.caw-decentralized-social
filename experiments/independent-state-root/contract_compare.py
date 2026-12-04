"""Compare a sealed independent record with the selected historical commitments."""
from common import bounded_read, digest, digest_text, encoded, fields, hx, load, raw, require
from comparison import receipt_evidence
from contract_commitment import authenticate_state
from contract_context import open_package, prepare

RECORD_SCHEMA = "oi09-contract-computation-record/1"


def load_pinned(path, pin, verifier):
    data = bounded_read(path)
    require(digest(data) == digest_text(pin), "RECORD_DIGEST_MISMATCH")
    record = load(data)
    fields(record, "schema verifier context_sha256 input_sha256 context transaction execution commitment "
           "finalized_local_block_state_root finalization limitations", "CONTRACT_RECORD_FIELDS")
    require(record["schema"] == RECORD_SCHEMA and record["verifier"] == verifier and
            encoded(record) == data, "RECORD_IDENTITY")
    return record


def compare_values(record, state, receipt, target_root):
    commitment = record["commitment"]
    rows = commitment["accounts"]
    calculated = {raw(row["address"], 20): row["new_rlp"] for row in rows}
    require(len(rows) == len(calculated) == 3 and set(calculated) == set(state.accounts), "RECORD_PARTICIPANTS")
    account_matches = {hx(addr): hx(acct.rlp_bytes()) == calculated[addr]
                       for addr, acct in state.accounts.items()}
    computed_storage = {raw(slot, 32): value for slot, value in record["execution"]["resulting_slots"].items()}
    child_slots = {slot.to_bytes(32, "big"): value for slot, value in state.slots.items()}
    require(set(computed_storage) == set(child_slots), "RECORD_STORAGE_SET")
    storage_matches = {hx(key): computed_storage[key] == value for key, value in child_slots.items()}
    addr = raw(record["context"]["contract_address"], 20)
    checks = {"finalized_state_root_equal": record["finalized_local_block_state_root"] == target_root,
              "account_rlp_equal": account_matches, "storage_value_or_absence_equal": storage_matches,
              "storage_root_equal": commitment["storage"]["computed_storage_root"] ==
              hx(state.accounts[addr].storage_root),
              "gas_used_equal": record["execution"]["gas_used"] == receipt["gas_used"],
              "status_equal": record["execution"]["status"] == receipt["status"],
              "effective_gas_price_metadata_equal": record["transaction"]["gas_price"] ==
              receipt["effective_gas_price_metadata"]}
    equal = all(all(value.values()) if isinstance(value, dict) else value for value in checks.values())
    return {"disposition": "MATCH" if equal else "MISMATCH", "checks": checks,
            "computed_finalized_root": record["finalized_local_block_state_root"],
            "retained_child_root": target_root}


def compare(record, record_pin, fixture, selected):
    package = prepare(fixture, selected)
    data = encoded(package)
    _, tx = open_package(data, package["context_sha256"])
    require(record["context"] == selected and record["context_sha256"] == package["context_sha256"] and
            record["input_sha256"] == digest(data), "COMPUTATION_INPUT_BINDING")
    require(record["commitment"]["parent_state_root"] == selected["parent_state_root"] and
            record["transaction"]["hash"] == hx(tx.hash) and record["transaction"]["sender"] == hx(tx.sender) and
            record["finalization"] == {"policy": selected["finalization_policy"], "actions": []} and
            record["finalized_local_block_state_root"] == record["commitment"]["transaction_post_state_root"],
            "COMPUTATION_RECORD_BINDING")
    f = load(fixture)
    target_root = f["child"]["header"]["stateRoot"]
    state = authenticate_state(raw(target_root, 32), f["child"]["witnesses"], selected, tx, child=True)
    receipt = receipt_evidence(f, tx, selected)
    return {"schema": "oi09-contract-comparison-record/1", "record_sha256": record_pin,
            "input_sha256": record["input_sha256"], "context_sha256": record["context_sha256"],
            "child_header_hash": selected["child_header_hash"], "receipt_root_verified": True,
            "authenticated_receipt": {k: receipt[k] for k in ("root", "status", "gas_used")},
            "receipt_rpc_metadata": {"effective_gas_price": receipt["effective_gas_price_metadata"]},
            **compare_values(record, state, receipt, target_root)}
