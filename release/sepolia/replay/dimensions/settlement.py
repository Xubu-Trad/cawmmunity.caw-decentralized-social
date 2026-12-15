"""Read the three settlement charges without altering the pinned EELS VM."""
from hashlib import sha256
import json
from pathlib import Path
import runpy
import sys

from ethereum.forks.amsterdam import fork
from ethereum.forks.amsterdam.vm import gas


def pinned(file, digest):
    if sha256(Path(file).read_bytes()).hexdigest() != digest:
        raise ValueError("unexpected source")


def positions(source, report):
    from ethereum_types.bytes import Bytes20, Bytes32
    path = Path(__file__).resolve().parents[1] / "accounts/reads.py"
    pinned(path, "0cb8a5bb9cba696b685c5fa96393a14d249783ab0e7fe8592e31ed3ced555a9a")
    module = runpy.run_path(str(path))
    (pre, post), anchors, result = module["replay"](source)
    if result != report["validationResult"]:
        raise ValueError("second EELS execution")
    history = Bytes20(bytes.fromhex("0000f90827f1c53a10cb7a02335b175320002935"))
    target = Bytes20(bytes.fromhex("96a410ea1f13b954a8657ae9fe32c4eb8d6a7cd0"))
    key = Bytes32(((report["block"] - 1) % 8191).to_bytes(32, "big"))

    def account(view, address):
        acct, storage = view.account(address)
        return {"wei": str(int(acct.balance)), "nonce": str(int(acct.nonce)),
                "codeHash": "0x" + acct.code_hash.hex(), "storageRoot": "0x" + storage.hex()}

    def sample(view):
        word = int(view.word(history, key)).to_bytes(32, "big")
        return {"history": account(view, history), "key": "0x" + key.hex(),
                "word": "0x" + word.hex()}

    before, after = sample(pre), sample(post)
    if report["block"] == 12339359:
        if pre.pre.get_account_optional(target) is not None or target not in post.diff.account_changes:
            raise ValueError("funding account")
        before["funding"] = None
        after["funding"] = account(post, target)
    return {"before": before, "after": after, "anchors": anchors}


def trace(source):
    pinned(fork.__file__, "2b71031832ada48bfd8cafdd9f6cd53c96ed27ae05637a916a7a09b2b3d97f3b")
    pinned(gas.__file__, "67973191c49234387186ad17316c556adab73723f782e95104dd3a949132367c")
    if fork.settle_transaction_gas is not gas.settle_transaction_gas:
        raise ValueError("unexpected settlement")
    path = Path(__file__).resolve().parents[1] / "receipts/eels.py"
    pinned(path, "29b8dcdd46b2195a832d7599ca38b0ac715b5286cc0a0ecda4108afd1190f6b4")
    execute = runpy.run_path(str(path))["execute"]
    rows = []
    code = gas.settle_transaction_gas.__code__

    def capture(fn, offset, result):
        if fn is not code or len(rows) >= 4096:
            raise ValueError("unexpected observation")
        rows.append([str(int(n)) for n in (result.execution_gas_used,
                    result.state_gas_used, result.gas_used)])

    monitor = sys.monitoring
    tool = monitor.DEBUGGER_ID  # receipts/eels.py owns PROFILER_ID
    event = monitor.events.PY_RETURN
    monitor.use_tool_id(tool, "caw-settlement")
    try:
        monitor.register_callback(tool, event, capture)
        monitor.set_local_events(tool, code, event)
        report = execute(source)
    finally:
        monitor.set_local_events(tool, code, 0)
        monitor.register_callback(tool, event, None)
        monitor.free_tool_id(tool)
    if len(rows) != len(report["receipts"]):
        raise ValueError("settlement count")
    return {"report": report, "rows": rows, **positions(source, report)}


if __name__ == "__main__":
    print(json.dumps(trace(sys.stdin.buffer.read(16 * 1024 * 1024 + 1)),
                     separators=(",", ":")))
