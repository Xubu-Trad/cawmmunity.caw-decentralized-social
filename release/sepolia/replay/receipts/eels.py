"""Export consensus receipts from one validated Amsterdam EELS execution."""

import json
import sys

from ethereum.crypto.hash import keccak256
from ethereum.forks.amsterdam.fork import apply_body
from ethereum.forks.amsterdam.stateless_guest import (
    deserialize_stateless_input,
    serialize_stateless_output,
    verify_stateless_new_payload,
)
from ethereum.merkle_patricia_trie import Trie, encode_node, root, trie_get, trie_set
from ethereum_rlp import rlp
from ethereum_types.bytes import Bytes
from ethereum_types.numeric import Uint

MAX_INPUT = 16 * 1024 * 1024
AMSTERDAM = 1791294816
SEPOLIA = 11155111


def execute(raw: bytes) -> dict:
    if sys.flags.optimize or len(raw) > MAX_INPUT or raw[:2] != b"\x15\x01":
        raise ValueError
    payload = deserialize_stateless_input(Bytes(raw))
    if payload.encode_bytes() != raw[2:] or int(payload.chain_id) != SEPOLIA:
        raise ValueError
    block = payload.new_payload_request.execution_payload
    if int(block.timestamp) < AMSTERDAM:
        raise ValueError

    # EELS discards its BlockOutput after checking the header commitments.
    # Observe that one return in CPython 3.12 without patching the guest or
    # replacing the execution logic. Do not export anything until it accepts.
    outputs = []
    monitor = sys.monitoring
    tool = monitor.PROFILER_ID
    event = monitor.events.PY_RETURN
    monitor.use_tool_id(tool, "caw-receipts")
    try:
        monitor.register_callback(tool, event, lambda code, pos, out: outputs.append(out))
        monitor.set_local_events(tool, apply_body.__code__, event)
        verdict = verify_stateless_new_payload(payload)
    finally:
        monitor.set_local_events(tool, apply_body.__code__, 0)
        monitor.register_callback(tool, event, None)
        monitor.free_tool_id(tool)

    result = serialize_stateless_output(verdict)
    if (len(result) != 43 or not verdict.successful_validation
            or int(verdict.chain_id) != SEPOLIA or int(verdict.schema_id) != 0x1501):
        raise ValueError
    (output,) = outputs
    rows = []
    reconstructed = Trie(secured=False, default=None)
    for index, (tx, key) in enumerate(zip(block.transactions, output.receipt_keys, strict=True)):
        if key != rlp.encode(Uint(index)):
            raise ValueError
        source = trie_get(output.transactions_trie, key)
        receipt = trie_get(output.receipts_trie, key)
        if source is None or receipt is None or encode_node(source) != tx:
            raise ValueError
        # EELS stores a legacy object or an already-prefixed typed envelope.
        # Its trie encoder RLP-encodes only the former.
        encoded = encode_node(receipt)
        trie_set(reconstructed, key, encoded)
        rows.append({"transactionHash": "0x" + keccak256(tx).hex(),
                     "receipt": "0x" + encoded.hex()})

    receipts_root = root(reconstructed)
    if receipts_root != block.receipts_root or receipts_root != root(output.receipts_trie):
        raise ValueError
    if max(output.block_gas_used, output.block_state_gas_used) != block.gas_used:
        raise ValueError
    return {
        "block": int(block.block_number),
        "hash": "0x" + block.block_hash.hex(),
        "receiptsRoot": "0x" + receipts_root.hex(),
        "validationResult": result.hex(),
        "executionGas": str(int(output.block_gas_used)),
        "stateGas": str(int(output.block_state_gas_used)),
        "cumulativeGas": str(int(output.cumulative_gas_used)),
        "receipts": rows,
    }


if __name__ == "__main__":
    try:
        reply = execute(sys.stdin.buffer.read(MAX_INPUT + 1))
    except Exception:
        sys.exit(1)
    print(json.dumps(reply, separators=(",", ":")))
