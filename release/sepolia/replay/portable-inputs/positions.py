"""Evaluate all listed positions in EELS. Receives no Geth values or proof answers."""
from hashlib import sha256
from pathlib import Path
import json
import runpy
import sys

from ethereum_types.bytes import Bytes20, Bytes32


def evaluate(raw, queries):
    script = Path(__file__).resolve().parents[1] / "accounts/reads.py"
    if sys.flags.optimize or sha256(script.read_bytes()).hexdigest() != "0cb8a5bb9cba696b685c5fa96393a14d249783ab0e7fe8592e31ed3ced555a9a":
        raise ValueError("reconcile reader")
    if not 0 < len(queries) <= 400 or sum(len(q["keys"]) for q in queries) > 1500:
        raise ValueError("read bounds")
    views, anchors, _ = runpy.run_path(str(script))["replay"](raw)

    def position(view, query):
        text = query["address"]
        address = Bytes20(bytes.fromhex(text[2:]))
        acct = view.pre.get_account_optional(address)
        if view.diff is not None:
            acct = view.diff.account_changes.get(address, acct)
        fields = None
        if acct is not None:
            account, storage = view.account(address)
            fields = [str(int(account.balance)), str(int(account.nonce)),
                      "0x" + account.code_hash.hex(), "0x" + storage.hex()]
        words = []
        for key in query["keys"]:
            value = view.word(address, Bytes32(bytes.fromhex(key[2:]))) if fields else 0
            words.append([key, "0x" + int(value).to_bytes(32, "big").hex()])
        return [text, fields, words]

    return {"anchors": [a[1] for a in anchors],
            "rows": [[position(view, query) for query in queries] for view in views]}


if __name__ == "__main__":
    result = evaluate(sys.stdin.buffer.read(16 * 1024 * 1024 + 1),
                      json.loads(Path("readset.json").read_bytes()))
    print(json.dumps(result, separators=(",", ":")))
