"""Recover missing local trial receipts when the receipts provider is gone.

Offline. Read an independently anchored hash-only header chain, a local list
of gaps and unordered raw transaction groups. Output ONLY the requested
ordinary receipts after all the required prefix commitments have verified.
No RPC, signing, key input, transaction submission or account selection.
"""
import json
import os
from pathlib import Path
import re
import runpy
import stat
import sys

from ethereum.forks.cancun.blocks import Header
from ethereum.forks.cancun.transactions import decode_transaction, encode_transaction
from ethereum.merkle_patricia_trie import Trie, root, trie_set
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

projection = runpy.run_path(str(Path(__file__).with_name("receipt_projection.py")))
lib, engine = projection["lib"], projection["e"]
need, hx, data, scalar = lib["need"], lib["hx"], lib["data"], lib["scalar"]
keccak = engine["keccak"]
empty = root(Trie(secured=False, default=None))
MiB = 1 << 20


def local(path, limit):
    # Used for data only. The program lock is public and checked by digest.
    p = Path(path)
    info = p.lstat()
    need(p.absolute() == p.resolve(strict=True) and stat.S_ISREG(info.st_mode)
         and not (info.st_mode & 0o077) and info.st_uid == os.getuid()
         and info.st_nlink == 1, "private input")
    return lib["read_file"](path, limit)


def lines(raw, count, length):
    need(0 < len(raw) and raw.count(b"\n") <= count, "input lines")
    records = raw.removesuffix(b"\n").split(b"\n")
    need(len(records) <= count, "row count")
    for value in records:
        row = value.removesuffix(b"\r")
        need(0 < len(row) <= length, "row size")
        yield row


def parse_gaps(items, end):
    holes = {}
    for g in items:
        need(isinstance(g, dict) and set(g) == {"block", "positions", "tailUnknown"}, "gaps")
        number, indices, tail = g["block"], g["positions"], g["tailUnknown"]
        need(type(number) is int and 1 <= number <= end and number not in holes
             and type(tail) is bool and isinstance(indices, list) and 0 < len(indices) <= 128,
             "gap fields")
        need(all(type(i) is int and 0 <= i < 128 for i in indices)
             and indices == sorted(set(indices)), "gap order")
        holes[number] = (tuple(indices), tail)
    need(0 < len(holes) <= 4096, "no gaps")
    return holes


def select(rows, request):
    # The fragment planner can know the first missing position without
    # knowing the eventual length of a block. Execution determines the end.
    indices, unknown = request
    need(indices[-1] < len(rows) <= 128, "position outside block")
    keep = list(indices)
    if unknown:
        keep.extend(range(indices[-1] + 1, len(rows)))
    return [rows[i] for i in keep]


def header(item):
    # Use all 20 fields in Cancun order. Ignore RPC transaction count,
    # identifiers and sender labels. The independently recomputed root
    # determines where each surviving body belongs.
    need(set(item).isdisjoint({"error", "result", "jsonrpc"})
         and item.get("withdrawals") == [] and item.get("uncles") == []
         and all(item.get(k) is None for k in ("requestsHash", "blockAccessListHash", "slotNumber")),
         "header profile")
    fields = tuple(scalar(item[k]) if i in (7, 8, 9, 10, 11, 15, 17, 18)
                   else data(item[k]) for i, k in enumerate(projection["fields"]))
    wire = rlp.encode(fields)
    h = rlp.decode_to(Header, wire)
    digest = keccak(wire)
    need(rlp.encode(h) == wire and data(item["hash"], 32) == digest, "block hash")
    need(h.ommers_hash == keccak(rlp.encode(())) and h.withdrawals_root == empty
         and not h.difficulty and not h.blob_gas_used and len(h.extra_data) <= 32
         and int(h.gas_used) <= int(h.gas_limit) <= 10**9
         and h.timestamp == 1900000000 + int(h.number), "local schedule")
    need((h.transactions_root == empty) == (h.receipt_root == empty) == (int(h.gas_used) == 0),
         "inconsistent empty block")
    need(int(h.number) > 4 or h.transactions_root != empty, "creation schedule")
    return h, digest


def timeline(items, end, tip):
    need(type(end) is int and 5 <= end <= 4096 and re.fullmatch(r"0x[0-9a-f]{64}", tip), "anchors")
    headers = {}
    for row in items:
        h, digest = header(row)
        n = int(h.number)
        need(1 <= n <= end and n not in headers, "header count")
        headers[n] = (h, digest)
    want = data(tip, 32)
    for n in range(end, 0, -1):
        need(n in headers and headers[n][1] == want, "anchored lineage")
        want = headers[n][0].parent_hash
    need(want == engine["GENESIS"], "local genesis")
    return headers


def batch(raw):
    if isinstance(raw, dict):
        need(set(raw) == {"id", "jsonrpc", "result"} and raw["jsonrpc"] == "2.0"
             and type(raw["id"]) in (str, int), "JSON-RPC")
        raw = raw["result"]
    values = [raw] if isinstance(raw, str) else raw
    need(isinstance(values, list) and 1 <= len(values) <= 128, "one block")
    group = tuple(data(tx, limit=256*1024) for tx in values)
    need(all(tx[:1] == b"\x02" for tx in group) and sum(map(len, group)) <= MiB, "type or size")
    return group


def tx_root(group):
    trie = Trie(secured=False, default=None)
    for i, raw in enumerate(group):
        trie_set(trie, rlp.encode(Uint(i)), raw)
    return root(trie)


def groups(paths):
    need(len(paths) <= 64, "input count")
    size = count = 0
    for path in paths:
        raw = local(path, 16*MiB)
        size += len(raw)
        need(size <= 40*MiB, "combined input")
        for row in lines(raw, 8192, 2*MiB):
            count += 1
            need(count <= 8192, "record count")
            decoded = json.loads(row.decode("utf8"), object_pairs_hook=lib["fields"],
                                 parse_float=lib["reject"], parse_constant=lib["reject"])
            yield batch(decoded)


def place(headers, last, incoming):
    indices = {}
    for n in range(1, last+1):
        h = headers[n][0]
        if h.transactions_root == empty:
            need(not h.gas_used and h.receipt_root == empty, "inconsistent empty block")
            continue
        need(h.transactions_root not in indices, "ambiguous history")
        indices[h.transactions_root] = n
    found = {}
    for group in incoming:
        key = tx_root(group)
        need(key in indices, "body outside prefix")
        n = indices[key]
        need(n not in found or found[n] == group, "incompatible copy")
        found[n] = group
    # Never trust a provider's claim that an empty record has no actions.
    pending = [n for n in indices.values() if n not in found]
    return found, pending


def prefix_bytes(headers, last, found):
    """Assemble only the committed raw groups needed for the selected height."""
    blocks = []
    size = 0
    for n in range(1, last+1):
        h = headers[n][0]
        group = found.get(n, ())
        need(tx_root(group) == h.transactions_root, "body commitment")
        for raw in group:
            tx = decode_transaction(raw)
            need(raw[0] == 2 and not tx.access_list and encode_transaction(tx) == raw,
                 "transaction profile")
        block = rlp.encode((h, group, (), ()))
        size += len(block)
        need(len(block) <= MiB and size <= 16*MiB, "block bounds")
        blocks.append(block)
    return b"".join(blocks)


def recover(headers, lock, requests, found):
    last = max(5, max(requests))
    parsed = engine["decode_chain"](prefix_bytes(headers, last, found), last, hx(headers[last][1]))
    state, _ = engine["empty_state"](parsed, json.loads(lock))
    past = [engine["GENESIS"]]
    output = []
    length = 0
    for i, (block, block_hash) in enumerate(parsed, 1):
        result = engine["execute"](block, state, past)
        past.append(block_hash)
        if i not in requests:
            continue
        rows = projection["receipt_rows"](block, block_hash, result)
        for row in select(rows, requests[i]):
            raw = json.dumps(row, separators=(",", ":")).encode()+b"\n"
            length += len(raw)
            need(len(raw) <= 192*1024 and length <= 8*MiB and len(output) < 32768, "output bound")
            output.append(raw)
    need(output, "no receipt")
    return b"".join(output)


def run(args):
    mode, lock_file, n, tip, gaps, blocks, *parts = args
    need(not sys.flags.optimize and mode in ("--plan", "--repair")
         and re.fullmatch("[1-9][0-9]{0,3}", n), "arguments")
    lock = lib["read_file"](lock_file, MiB)
    need(lib["digest"](lock) == engine["LOCK"], "source lock")
    end = int(n)
    requests = parse_gaps((lib["record"](r) for r in lines(local(gaps, 2*MiB), 4096, 4096)), end)
    headers = timeline((lib["record"](r) for r in lines(local(blocks, 8*MiB), 4096, 96*1024)), end, tip)
    last = max(5, max(requests))
    found, pending = place(headers, last, groups(parts))
    if mode == "--plan":
        return b"".join(json.dumps({"block":i, "hash":hx(headers[i][1])},
                                   separators=(",", ":")).encode()+b"\n" for i in pending)
    need(not pending, "missing bodies")
    return recover(headers, lock, requests, found)


if __name__ == "__main__":
    try:
        need(not sys.stdout.isatty(), "private output")
        sys.stdout.buffer.write(run(sys.argv[1:]))
    except Exception:
        print("INCOMPLETE. Check the private gap list, header chain, lock and transaction groups.",
              file=sys.stderr)
        sys.exit(2)
