"""Offline Amsterdam EELS guest. One binary request, one binary verdict."""

import sys

from ethereum.forks.amsterdam.stateless_guest import (
    deserialize_stateless_input,
    serialize_stateless_output,
    verify_stateless_new_payload,
)
from ethereum_types.bytes import Bytes

MAX_INPUT = 16 * 1024 * 1024
AMSTERDAM = 1791294816
SEPOLIA = 11155111


def execute(raw: bytes) -> bytes:
    if sys.flags.optimize or len(raw) > MAX_INPUT or raw[:2] != b"\x15\x01":
        raise ValueError
    payload = deserialize_stateless_input(Bytes(raw))
    if payload.encode_bytes() != raw[2:] or int(payload.chain_id) != SEPOLIA:
        raise ValueError
    if int(payload.new_payload_request.execution_payload.timestamp) < AMSTERDAM:
        raise ValueError

    verdict = verify_stateless_new_payload(payload)
    result = serialize_stateless_output(verdict)
    if len(result) != 43 or int(verdict.chain_id) != SEPOLIA or int(verdict.schema_id) != 0x1501:
        raise ValueError
    return result


if __name__ == "__main__":
    try:
        reply = execute(sys.stdin.buffer.read(MAX_INPUT + 1))
    except Exception:
        sys.exit(1)
    sys.stdout.buffer.write(reply)
