"""Read unordered ordinary receipts without the JavaScript verifier or the app.

Only for the locked local Cancun profile. The caller provides an external
height, final header hash and program binding. Deliberately strict about
conflicting copies. No requests, transaction bodies or account selectors.
"""
from itertools import permutations
import json
from pathlib import Path
import re
import runpy

from ethereum.forks.cancun.blocks import Log
from ethereum.forks.cancun.bloom import logs_bloom
from ethereum.merkle_patricia_trie import Trie, root, trie_set
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

gap = runpy.run_path(str(Path(__file__).with_name("receipt_gap.py")))
lib = gap["lib"]
need, hx, scalar, data = lib["need"], lib["hx"], lib["scalar"], lib["data"]
keccak, digest = gap["keccak"], lib["digest"]
MiB = 1 << 20


def raw_records(paths):
    need(1 <= len(paths) <= 64, "input count")
    size = count = 0
    for path in paths:
        raw = gap["local"](path, 8 * MiB)
        size += len(raw)
        need(size <= 32 * MiB, "archive size")
        for line in gap["lines"](raw, 16384, 2 * MiB):
            count += 1
            need(count <= 16384, "archive lines")
            row = json.loads(line.decode("utf8"), object_pairs_hook=lib["fields"],
                             parse_constant=lib["reject"], parse_float=lib["reject"])
            if isinstance(row, dict) and ("result" in row or "jsonrpc" in row):
                need(set(row) == {"id", "jsonrpc", "result"} and row["jsonrpc"] == "2.0"
                     and type(row["id"]) in (str, int), "RPC envelope")
                row = row["result"]
            if isinstance(row, list):
                need(len(row) <= 128 and all(isinstance(i, dict) and "transactionIndex" in i
                                           for i in row), "receipt group")
                yield from row
            else:
                yield row


def field_values(d, keys):
    return {key: d[key] for key in keys}


def add(target, key, record, cap):
    if key in target:
        need(target[key] == record, "disagreeing copies")
    else:
        need(len(target) < cap, "inventory bound")
        target[key] = record


def split(records, end):
    headers, proofs, entries = {}, {}, {}
    keys = gap["projection"]["fields"] + ["hash", "withdrawals", "uncles"]
    fields = "blockNumber blockHash transactionIndex type status cumulativeGasUsed logsBloom logs".split()
    submitted = 0
    for r in records:
        submitted += 1
        need(submitted <= 32768 and isinstance(r, dict) and
             not ({"error", "result", "jsonrpc"} & r.keys()), "bad response")
        need(sum(k in r for k in ("number", "transactionIndex", "accountProof")) == 1, "record kind")
        if "accountProof" in r:
            key = data(r["address"], 20)
            add(proofs, key, field_values(r, "address nonce balance codeHash storageHash accountProof storageProof".split()), 4)
        elif "number" in r:
            need(all(r.get(s) is None for s in ("requestsHash", "blockAccessListHash", "slotNumber")), "fork")
            n = int(scalar(r["number"], 64))
            need(1 <= n <= end, "header range")
            add(headers, n, field_values(r, keys), end)
        else:
            n, i = int(scalar(r["blockNumber"], 64)), int(scalar(r["transactionIndex"], 64))
            need(1 <= n <= end and 0 <= i < 128, "receipt position")
            add(entries.setdefault(n, {}), i, field_values(r, fields), 128)
    return headers, proofs, entries


def roles(proofs, state_root, binding):
    need(len(proofs) == 4 and re.fullmatch("[0-9a-f]{64}", binding), "programs")
    pairs = []
    for address, p in proofs.items():
        lib["proof_nodes"](p, address, state_root)
        code = data(p["codeHash"], 32)
        need(code != keccak(b"") and any(address), "expected code")
        pairs.append((hx(address), hx(code)))
    for order in permutations(pairs):
        raw = json.dumps(["caw/local-storage/1", order], separators=(",", ":")).encode()
        if digest(raw) == binding:
            return tuple(data(address, 20) for address, _ in order)
    raise ValueError("program binding")


def receipt(r, block, index, log_index):
    h, block_hash = block
    labels = dict(blockHash=hx(block_hash), blockNumber=hex(int(h.number)), transactionIndex=hex(index))
    need(all(r[k] == v for k, v in labels.items()), "position")
    kind = int(scalar(r["type"], 8))
    status = scalar(r["status"], 8)
    gas = scalar(r["cumulativeGasUsed"], 64)
    events = r["logs"]
    need(kind in (0, 1, 2) and int(status) in (0, 1) and isinstance(events, list)
         and len(events) <= 128 and (status or not events), "receipt profile")
    logs = []
    for j, event in enumerate(events, log_index):
        need(isinstance(event, dict) and j < 1024 and event.get("removed", False) is False, "log")
        for k, value in dict(labels, logIndex=hex(j)).items():
            need(k not in event or event[k] == value, "log position")
        topics = event["topics"]
        need(isinstance(topics, list) and len(topics) <= 4, "topics")
        logs.append(Log(address=data(event["address"], 20), topics=tuple(data(v, 32) for v in topics),
                        data=data(event["data"], limit=16384)))
    events = tuple(logs)
    bloom = logs_bloom(events)
    need(data(r["logsBloom"], 256) == bloom, "receipt bloom")
    payload = rlp.encode((status, gas, bloom, tuple((e.address, e.topics, e.data) for e in events)))
    wire = (bytes([kind]) if kind else b"") + payload
    need(len(wire) <= 128 * 1024, "receipt bytes")
    return wire, int(gas), bool(status), events


def check_batch(block, rows):
    h, _ = block
    need((int(h.number) > 4 or len(rows) == 1) and set(rows) == set(range(len(rows))), "receipt gap")
    receipts = Trie(secured=False, default=None)
    prior_gas = size = 0
    logs, result = [], []
    for i in range(len(rows)):
        wire, gas, success, events = receipt(rows[i], block, i, len(logs))
        need(prior_gas < gas <= int(h.gas_used), "cumulative gas")
        prior_gas = gas
        size += len(wire)
        need(size <= MiB and (int(h.number) > 4 or success), "receipt limit or creation")
        trie_set(receipts, rlp.encode(Uint(i)), wire)
        logs.extend(events)
        result.append((success, events))
    need(root(receipts) == h.receipt_root and h.bloom == logs_bloom(tuple(logs))
         and prior_gas == int(h.gas_used), "header receipts")
    return result


def verify(records, end, tip, binding):
    need(type(end) is int and 5 <= end <= 4096, "interval")
    frames, paths, batches = split(records, end)
    headers = gap["timeline"](frames.values(), end, tip)
    programs = roles(paths, headers[end][0].state_root, binding)
    need(sum(len(set_) for set_ in batches.values()) <= 4096 and
         sum(int(header.gas_used) for header, _ in headers.values()) <= 500000000, "trial limits")
    # Authenticate even the suffix before allowing a historical view.
    response = [(hx(headers[n][1]), check_batch(headers[n], batches.get(n, {}))) for n in range(1, end+1)]
    return programs, response
