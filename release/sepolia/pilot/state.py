"""Recover the public funding delta using only the Amsterdam witness."""
import json
import runpy
import sys
from pathlib import Path

from ethereum_types.bytes import Bytes20

target = Bytes20(bytes.fromhex("96a410ea1f13b954a8657ae9fe32c4eb8d6a7cd0"))
reader = runpy.run_path(str(Path(__file__).resolve().parents[1] / "replay" / "accounts" / "reads.py"))
check = reader["check"]
check(not sys.flags.optimize)
payload = sys.stdin.buffer.read(16 * 1024 * 1024 + 1)
(pre, post), anchors, result = reader["replay"](payload)
check(pre.pre.get_account_optional(target) is None)
check(target in post.diff.account_changes)
account, storage = post.account(target)
print(json.dumps({
    "anchors": anchors, "validationResult": result, "before": None,
    "after": {"wei": str(account.balance), "nonce": str(account.nonce),
              "codeHash": reader["encoded"](account.code_hash),
              "storageRoot": reader["encoded"](storage)}
}, separators=(",", ":")))
