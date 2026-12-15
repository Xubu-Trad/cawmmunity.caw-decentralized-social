"""Read only requested fields with EELS. No Geth response or RPC proof is accepted here."""
import json
import sys
from pathlib import Path

from ethereum.crypto.hash import keccak256
from ethereum.forks.amsterdam.block_access_lists import BlockAccessListBuilder
from ethereum.forks.amsterdam.fork import execute_block
from ethereum.forks.amsterdam.fork_types import ExecutionGas, StateGas
from ethereum.forks.amsterdam.incremental_mpt import (
    decode_witness_to_mpt, mpt_root, mpt_set_storage_slots,
)
from ethereum.forks.amsterdam.state_tracker import BlockState, TransactionState
from ethereum.forks.amsterdam.stateless import validate_headers
from ethereum.forks.amsterdam.stateless_guest import (
    deserialize_stateless_input, serialize_stateless_output, verify_stateless_new_payload,
)
from ethereum.forks.amsterdam.vm import BlockEnvironment, TransactionEnvironment
from ethereum.forks.amsterdam.vm.gas import GasMeter
from ethereum.forks.amsterdam.vm.interpreter import create_evm, process_call
from ethereum.forks.amsterdam.witness_state import WitnessState, build_code_db, build_node_db
from ethereum.merkle_patricia_trie import EMPTY_TRIE_ROOT
from ethereum_types.bytes import Bytes, Bytes20, Bytes32
from ethereum_types.numeric import U64, U256, Uint


def check(ok):
    if not ok:
        raise ValueError("incomplete EELS read")


def hex_data(s):
    check(type(s) is str and s.startswith("0x"))
    value = bytes.fromhex(s[2:])
    check(encoded(value) == s)
    return Bytes(value)


def encoded(data):
    return "0x" + data.hex()


class Snapshot:
    """Apply the successful block diff to the validated parent view."""

    def __init__(self, pre, diff=None):
        self.pre = pre
        self.diff = diff

    def account(self, addr):
        account = self.pre.get_account_optional(addr)
        root = self.pre._storage_root_cache[addr]
        if self.diff is not None:
            account = self.diff.account_changes.get(addr, account)
            if addr in self.diff.storage_clears:
                root = EMPTY_TRIE_ROOT
            if addr in self.diff.storage_changes:
                trie = decode_witness_to_mpt(self.pre._node_db, root, secured=True, default=U256(0))
                mpt_set_storage_slots(trie, self.diff.storage_changes[addr])
                root = mpt_root(trie)
        check(account is not None)
        return account, root

    def word(self, addr, slot):
        if self.diff is not None:
            writes = self.diff.storage_changes.get(addr, {})
            if slot in writes:
                return writes[slot]
            if addr in self.diff.storage_clears:
                return U256(0)
        return self.pre.get_storage(addr, slot)

    def read(self, request, point):
        method, address, fields = request
        addr = Bytes20(hex_data(address))
        acct, storage = self.account(addr)
        if method == "eth_getProof":
            check(0 < len(fields) <= 8)
            keys = [Bytes32(hex_data(x)) for x in fields]
            return dict(address=address, balance=hex(acct.balance), nonce=hex(acct.nonce),
                        codeHash=encoded(acct.code_hash), storageHash=encoded(storage),
                        storageProof=[dict(key=encoded(k), value=hex(self.word(addr, k))) for k in keys])
        if method == "eth_getCode":
            check(fields is None)
            if self.diff and acct.code_hash in self.diff.code_changes:
                code = self.diff.code_changes[acct.code_hash]
            else:
                code = self.pre.get_code(acct.code_hash)
            check(len(code) and keccak256(code) == acct.code_hash)
            return encoded(code)
        # Getters are confined to the pinned synthetic local state fixture.
        # No arbitrary calls against an RPC, a public deployment or a wallet.
        check(method == "eth_call" and point is not None and self.diff is None)
        return static(self.pre, point, addr, hex_data(fields))


def static(state, point, addr, data):
    check(len(data) == 36)
    zero = Bytes20(bytes(20))
    blank = Bytes32(bytes(32))
    block = BlockEnvironment(
        chain_id=U64(11155111), state=BlockState(state), block_gas_limit=Uint(30000000),
        block_hashes=[], coinbase=zero, number=Uint(int(point["number"], 16)),
        base_fee_per_gas=Uint(1), time=U256(int(point["timestamp"], 16)), prev_randao=blank,
        excess_blob_gas=U64(0), parent_beacon_block_root=blank,
        block_access_list_builder=BlockAccessListBuilder(), slot_number=U64(0),
    )
    budget = ExecutionGas(Uint(1000000))
    no_state_gas = StateGas(Uint(0))
    tx = TransactionEnvironment(
        origin=zero, recipient=addr, is_create=False, data=data, value=U256(0),
        gas_limit=Uint(1000000), effective_gas_price=Uint(0), execution_gas_grant=budget,
        state_gas_reservoir=no_state_gas, calldata_floor=Uint(0), access_list_addresses=set(),
        access_list_storage_keys=set(), accounts_with_paid_writes=set(),
        state=TransactionState(block.state), blob_versioned_hashes=(), authorizations=(),
        index_in_block=None, tx_hash=None,
    )
    meter = GasMeter(gas_left=budget, state_gas_left=no_state_gas, state_gas_baseline=no_state_gas)
    evm = create_evm(block, tx, meter)
    evm.is_static = True
    process_call(evm)
    check(not evm.error and 0 < len(evm.output) <= 4096 and not evm.logs and not evm.accounts_to_delete)
    check(not tx.state.storage_writes and not tx.state.account_writes and not tx.state.code_writes)
    return encoded(evm.output)


def replay(raw):
    check(raw[:2] == b"\x15\x01" and len(raw) <= 16*1024*1024)
    payload = deserialize_stateless_input(Bytes(raw))
    check(payload.encode_bytes() == raw[2:] and int(payload.chain_id) == 11155111)
    block = payload.new_payload_request.execution_payload
    check(int(block.timestamp) >= 1791294816)
    # Collect only the return value. Do not replace any function, validation
    # step, witness, hash or state in the execution specification.
    outputs = []
    monitor = sys.monitoring
    ident = monitor.PROFILER_ID
    event = monitor.events.PY_RETURN
    monitor.use_tool_id(ident, "caw-account-read")
    try:
        monitor.register_callback(ident, event, lambda code, pos, out: outputs.append(out))
        monitor.set_local_events(ident, execute_block.__code__, event)
        verdict = verify_stateless_new_payload(payload)
    finally:
        monitor.set_local_events(ident, execute_block.__code__, 0)
        monitor.register_callback(ident, event, None)
        monitor.free_tool_id(ident)
    result = serialize_stateless_output(verdict)
    check(len(result) == 43 and verdict.successful_validation and int(verdict.chain_id) == 11155111
          and int(verdict.schema_id) == 0x1501)
    (diff,) = outputs
    witness = payload.witness
    parents, _ = validate_headers(witness.headers)
    root = parents[-1].state_root
    pre = WitnessState(build_node_db(witness.state), root, build_code_db(witness.codes))
    # compute_state_root reuses cached storage roots for balance- or
    # nonce-only changes. A fresh witness view has not executed the block.
    # Populate that cache from the authenticated parent trie, including
    # accounts with no storage write, before independently folding the diff.
    for address in diff.account_changes:
        pre.get_account_optional(address)
    check(pre.compute_state_root(diff) == block.state_root)
    return [Snapshot(pre), Snapshot(pre, diff)], [
        [encoded(block.parent_hash), encoded(root)], [encoded(block.block_hash), encoded(block.state_root)]
    ], result.hex()


def run(packet):
    check(not sys.flags.optimize and 0 < len(packet["queries"]) <= 512)
    points = [None, None]
    if set(packet) == {"queries", "file"}:
        views, anchors, verdict = replay(Path(packet["file"]).read_bytes())
    else:
        check(set(packet) == {"queries", "local"})
        world = packet["local"]
        check(set(world) == {"before", "after", "state", "codes"})
        points = [world["before"], world["after"]]
        anchors = [[p["hash"], p["stateRoot"]] for p in points]
        nodes = build_node_db(tuple(map(hex_data, world["state"])))
        codes = build_code_db(tuple(map(hex_data, world["codes"])))
        views = [Snapshot(WitnessState(nodes, Bytes32(hex_data(root)), codes)) for _, root in anchors]
        verdict = None
    values = []
    for index, request in packet["queries"]:
        check(index in (0, 1))
        values.append(views[index].read(request, points[index]))
    return {"anchors": anchors, "verdict": verdict, "values": values}


if __name__ == "__main__":
    raw_input = sys.stdin.buffer.read(20*1024*1024+1)
    check(len(raw_input) <= 20*1024*1024)
    print(json.dumps(run(json.loads(raw_input)), separators=(",", ":")))
