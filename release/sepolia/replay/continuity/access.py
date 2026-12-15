"""Return the actual access list and read both authenticated views in EELS."""
from hashlib import sha256
import json
from pathlib import Path
import runpy
import sys

from ethereum.forks.amsterdam.block_access_lists import build_block_access_list
from ethereum_rlp import rlp
from ethereum_types.bytes import Bytes20, Bytes32


def require(ok):
    if not ok:
        raise ValueError("Incomplete linked state evaluation")


def access(raw):
    # Listen to the canonical list being returned. The existing reader independently
    # observes execute_block, checks the verdict and computes the post-state root.
    module = Path(__file__).resolve().parents[1] / "accounts/reads.py"
    require(not sys.flags.optimize and sha256(module.read_bytes()).hexdigest() ==
            "0cb8a5bb9cba696b685c5fa96393a14d249783ab0e7fe8592e31ed3ced555a9a")
    replay = runpy.run_path(str(module))["replay"]
    watch = sys.monitoring
    observer = watch.COVERAGE_ID
    code = build_block_access_list.__code__
    lists = []
    watch.use_tool_id(observer, "caw-read-set")
    try:
        watch.register_callback(observer, watch.events.PY_RETURN,
                                lambda frame, pc, value: lists.append(rlp.encode(value)))
        watch.set_local_events(observer, code, watch.events.PY_RETURN)
        views, anchors, _ = replay(raw)
    finally:
        watch.set_local_events(observer, code, 0)
        watch.register_callback(observer, watch.events.PY_RETURN, None)
        watch.free_tool_id(observer)
    (encoded,) = lists
    require(0 < len(encoded) <= 256 * 1024)
    rows = rlp.decode(encoded)
    require(rlp.encode(rows) == encoded and 0 < len(rows) <= 512)
    selection = []
    for address, changes, reads, _, _, _ in rows:
        words = [w for w, _ in changes] + list(reads)
        require(len(words) <= 256 and all(len(w) <= 32 for w in words))
        selection.append((Bytes20(address), [Bytes32(w.rjust(32, b"\0")) for w in words]))
    require(sum(len(keys) for _, keys in selection) <= 2048)

    # Read values in batches, sharing only this execution's verified views.
    groups, batch, slots = [], [], 0
    for address, keys in selection:
        if len(batch) == 400 or slots + len(keys) > 1500:
            groups.append(batch)
            batch, slots = [], 0
        batch.append((address, keys))
        slots += len(keys)
    groups.append(batch)
    require(len(groups) <= 3)

    def observe(view, address, keys):
        value = view.pre.get_account_optional(address)
        if view.diff is not None:
            value = view.diff.account_changes.get(address, value)
        fields = None
        if value is not None:
            account, storage = view.account(address)
            fields = [str(int(account.balance)), str(int(account.nonce)),
                      "0x" + account.code_hash.hex(), "0x" + storage.hex()]
        answers = []
        for word in keys:
            n = 0 if value is None else int(view.word(address, word))
            answers.append(["0x" + word.hex(), "0x" + n.to_bytes(32, "big").hex()])
        return ["0x" + address.hex(), fields, answers]

    return {"raw": "0x" + encoded.hex(), "anchors": [row[1] for row in anchors],
            "batches": [len(batch) for batch in groups],
            "rows": [[observe(view, *r) for batch in groups for r in batch] for view in views]}


if __name__ == "__main__":
    print(json.dumps(access(sys.stdin.buffer.read(16 * 1024 * 1024 + 1)), separators=(",", ":")))
