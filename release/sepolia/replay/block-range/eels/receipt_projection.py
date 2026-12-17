"""Derive ordinary result files from a *private* pre-existing trial for tests.

A holder with native hash-only block and block receipt responses needs no
exporter. No signed bodies, environment settings or names go into the report.
"""
import json
import os
from pathlib import Path
import runpy
import sys

from ethereum.trace import set_evm_trace
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

lib = runpy.run_path(str(Path(__file__).with_name("ordinary.py")))
e = lib["engine"]
hx, need, digest = lib["hx"], lib["need"], lib["digest"]
fields = ("parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom "
          "difficulty number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas "
          "withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot").split()


def receipt_rows(block, block_hash, result):
    records = []
    n = hex(int(block.header.number))
    for i, tx in enumerate(block.transactions):
        rec = e["decode_receipt"](e["trie_get"](result.receipts_trie, rlp.encode(Uint(i))))
        kind = tx[0] if isinstance(tx, bytes) else 0
        need(kind in (0, 1, 2), "trial receipt type")
        records.append(dict(type=hex(kind), blockHash=hx(block_hash), blockNumber=n,
                            transactionIndex=hex(i), status=hex(int(rec.succeeded)),
                            cumulativeGasUsed=hex(int(rec.cumulative_gas_used)), logsBloom=hx(rec.bloom),
                            logs=[dict(address=hx(event.address), topics=list(map(hx, event.topics)),
                                       data=hx(event.data)) for event in rec.logs]))
    return records


def header(block, identifier):
    row = rlp.decode(rlp.encode(block.header))
    v = dict(zip(fields, map(hx, row), strict=True))
    for i in (7, 8, 9, 10, 11, 15, 17, 18):
        v[fields[i]] = hex(int.from_bytes(row[i], "big"))
    v.update(hash=hx(identifier), withdrawals=[], uncles=[],
             transactions=[hx(e["keccak"](t if isinstance(t, bytes) else rlp.encode(t)))
                           for t in block.transactions])
    return v


def project(n, tip, lock, bodies, nodes):
    need(not sys.flags.optimize and digest(lock) == e["LOCK"], "source lock")
    blocks = e["decode_chain"](bodies, n, tip)
    meta = json.loads(lock)
    state, addresses = e["empty_state"](blocks, meta)
    book, trace = e["Journal"](addresses), e["Reads"]()
    past = [e["GENESIS"]]
    old = set_evm_trace(trace)
    lines = {"headers.ndjson": [], "receipts.ndjson": []}
    try:
        for i, (block, identifier) in enumerate(blocks, 1):
            result = e["execute"](block, state, past)
            past.append(identifier)
            book.observe(block, result)
            lines["headers.ndjson"].append(header(block, identifier))
            rows = receipt_rows(block, identifier, result)
            if rows:
                lines["receipts.ndjson"].append(rows)
        view = book.snapshot(n, past[-1], state, trace)
        e["AccountNodes"](nodes).confirm(blocks[-1][0].header, state, addresses, meta, view["contractRoots"])
    finally:
        set_evm_trace(old)
    return lines, view


def export(argv):
    n, tip, lock, bodies, nodes, target = argv
    read = lib["read_file"]
    lines, state = project(int(n), tip, read(lock, 1 << 20), read(bodies, 16 << 20), read(nodes, 2 << 20))
    folder = Path(target)
    folder.mkdir(mode=0o700)
    for name, rows in lines.items():
        raw = b"".join(json.dumps(r, separators=(",", ":")).encode() + b"\n" for r in rows)
        need(len(raw) <= 8 << 20, "file bound")
        fd = os.open(folder / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "wb") as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
    return dict(scope="HELD_RECEIPT_PROJECTION", blocks=int(n), receipts=state["transactions"],
                reverted=state["reverted"], acquisition=False, independentCustody=False)


if __name__ == "__main__":
    try:
        print(json.dumps(export(sys.argv[1:])))
    except Exception as exc:
        print("INCOMPLETE. Check the pinned trial, earlier block exports and new folder.",
              type(exc).__name__, file=sys.stderr)
        sys.exit(2)
