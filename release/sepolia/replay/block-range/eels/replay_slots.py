"""Private pipe from an offline EELS prefix replay to the selective reader.

The worker never needs a requested name, query keys, storage table or receipt
as an input. Only the caller can select which proofs to return. Local trials
only. Never treat an archive-supplied hash as authentication.
"""
from itertools import permutations
import json
import os
from pathlib import Path
import re
import runpy
import stat
import sys

from ethereum_rlp import rlp

gap = runpy.run_path(str(Path(__file__).with_name("receipt_gap.py")))
engine, lib = gap["engine"], gap["lib"]
need, hx, data = lib["need"], lib["hx"], lib["data"]
lines, local, MiB = gap["lines"], gap["local"], gap["MiB"]
SCHEMA = "caw/local-storage/1"


def encode(value):
    return json.dumps(value, separators=(",", ":")).encode()


def account_paths(raw, root, binding):
    targets = set()
    nodes = set()
    roles = []
    for row in lines(raw, 4, 192*1024):
        account = lib["record"](row)
        need(set(account) == {"accountProof", "address", "balance", "codeHash",
                              "nonce", "storageHash", "storageProof"}, "account fields")
        target = data(account["address"], 20)
        need(target not in targets, "duplicate account")
        targets.add(target)
        roles.append([account["address"], account["codeHash"]])
        nodes.update(lib["proof_nodes"](account, target, root))
    need(len(targets) == 4 and all(len(n) <= 1024 for n in nodes), "program paths")
    # Early refusal only. A plausible ordering cannot replace the order
    # actually created by execution. Check that again before returning.
    need(any(lib["digest"](encode([SCHEMA, order])) == binding
             for order in permutations(roles)), "foreign programs")
    return targets, sorted(nodes)


def comparison(view):
    """Bind the executed accounts to the separate receipt reconstruction.

    The receiver checks the same ordered list. Keep account names, complete
    views and storage tables off the command's public output.
    """
    rows = []
    for account in sorted(view["names"].values(), key=lambda a: a["tokenId"]):
        fields = [account[k] for k in ("tokenId", "owner", "Epoch", "Credit", "Stake",
                                      "Direct", "Rewards", "Pending")]
        posts = [[post[k] for k in ("ID", "Block", "Sequence", "Writer", "Epoch", "Body")]
                 for post in account["posts"] or []]
        rows.append(fields + [posts])
    moves = [[t[k] for k in ("Block", "ID", "From", "To")] for t in view["ownership"]]
    values = [view[k] for k in ("height", "head", "transactions", "reverted", "gas",
                                "totalCredit", "totalStaked", "escrow", "walletTokens")]
    return lib["digest"](json.dumps(["caw/local-view/1", values, moves, rows],
                                    ensure_ascii=False, separators=(",", ":")).encode())


def project(headers, last, end, found, lock, binding, accounts, *, rebuild=False):
    targets, nodes = account_paths(accounts, headers[last][0].state_root, binding)
    raw = gap["prefix_bytes"](headers, last, found)
    tables, blocks = [], []
    size = 0

    def record(block, identifier, execution):
        nonlocal size
        h = gap["projection"]["header"](block, identifier)
        h["transactions"] = []
        batch = gap["projection"]["receipt_rows"](block, identifier, execution)
        size += len(encode(h)) + len(encode(batch)) + 4
        need(size <= 8*MiB, "records budget")
        blocks.append([h, batch])

    def capture(n, head, view, state, addresses, trace):
        need(n == last and set(addresses) == targets, "role set")
        for address in addresses:
            code = state.get_account_optional(address).code_hash
            keys = trace.touched[address]
            need(len(keys) <= 4096, "storage size")
            cells = sorted([hx(gap["keccak"](k)), hex(int(state.get_storage(address, k)))]
                           for k in keys)
            tables.append([hx(address), hx(code), cells])

    # replay() confirms all four templates and storage roots AFTER capture.
    # No response escapes if the final confirmation fails.
    evidence = engine["replay"](raw, b"".join(nodes), lock, last, hx(headers[last][1]), [],
                                observe=capture, project_block=record if rebuild else None)
    roles = [r[:2] for r in tables]
    need(len(roles) == 4 and lib["digest"](encode([SCHEMA, roles])) == binding, "program binding")
    suffix = [[hx(field) for field in rlp.decode(rlp.encode(headers[i][0]))]
              for i in range(last, end+1)]
    frame = [SCHEMA, suffix, [hx(x) for x in nodes], tables, []]
    if rebuild:
        need(len(blocks) == last, "prefix coverage")
        result = encode(["caw/local-rebuild/1", frame, blocks, comparison(evidence["views"][-1])])
    else:
        result = encode(frame)
    need(len(result) <= 8*MiB, "pipe size")
    return result


def run(args):
    mode, lock_file, p, n, tip, binding, *parts = args
    need(not sys.flags.optimize and mode in ("--plan", "--project", "--rebuild")
         and all(re.fullmatch("[1-9][0-9]{0,3}", k) for k in (p, n))
         and re.fullmatch("[0-9a-f]{64}", binding), "arguments")
    last, end = int(p), int(n)
    need(5 <= last <= end <= 4096, "interval")
    lock = lib["read_file"](lock_file, MiB)
    need(lib["digest"](lock) == engine["LOCK"], "source lock")
    stream = lines(local("headers.ndjson", 8*MiB), 4096, 96*1024)
    headers = gap["timeline"]((lib["record"](r) for r in stream), end, tip)
    found, pending = gap["place"](headers, last, gap["groups"](parts))
    if mode == "--plan":
        return encode([dict(block=i, hash=hx(headers[i][1])) for i in sorted(pending)])
    need(not pending, "missing transaction groups")
    return project(headers, last, end, found, lock, binding, local("accounts.ndjson", MiB),
                   rebuild=mode == "--rebuild")


if __name__ == "__main__":
    try:
        out = os.fstat(1).st_mode
        need(stat.S_ISFIFO(out) or stat.S_ISSOCK(out), "private pipe only")
        sys.stdout.buffer.write(run(sys.argv[1:]))
    except (ValueError, KeyError, IndexError):
        print("INCOMPLETE. Check the local trial profile, commitments and private replay inputs.",
              file=sys.stderr)
        sys.exit(2)
    except Exception:
        print("INCOMPLETE. Execution could not finish. Do not count as a data refusal.", file=sys.stderr)
        sys.exit(3)
