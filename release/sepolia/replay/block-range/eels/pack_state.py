"""Extract a local state proof from a complete replay. No export of signed bodies.

The receiver gets headers, account paths, hashed storage and public post preimages.
The program binding must reach the receiver by an authenticated separate route.
"""
import json
import os
from pathlib import Path
import re
import runpy
import sys

from ethereum_rlp import rlp

ordinary = runpy.run_path(str(Path(__file__).with_name("ordinary.py")))
engine = ordinary["engine"]
read, need = engine["read_file"], engine["need"]
hx, digest, keccak = engine["as_hex"], engine["digest"], engine["keccak"]
SCHEMA = "caw/local-storage/1"


def export(raw, terminal, lock, height, tip, point, paths):
    need(5 <= point <= height <= 4096, "point")
    blocks = engine["decode_chain"](raw, height, tip)
    pins = json.loads(lock)
    headers = [[hx(v) for v in rlp.decode(rlp.encode(block.header))]
               for block, _ in blocks[point - 1:]]
    frames = {}

    def sample(n, header, view, state, addresses, trace):
        proof = terminal if n == height else paths
        # Recheck even earlier roots against actual account paths. There
        # is no option to substitute an earlier replay-only snapshot.
        engine["AccountNodes"](proof).confirm(header, state, addresses, pins, view["contractRoots"])
        accounts = []
        program = []
        for addr in addresses:
            code = state.get_account_optional(addr).code_hash
            cells = sorted([hx(keccak(k)), hex(int(state.get_storage(addr, k)))]
                           for k in trace.touched[addr])
            need(len(cells) <= 4096, "state size")
            accounts.append([hx(addr), hx(code), cells])
            program.append([hx(addr), hx(code)])
        frames[n] = program
        if n != point:
            return
        entries = []
        for account in view["names"].values():
            for post in account["posts"] or []:
                body = post["Body"]
                need(len(body.encode()) <= 8192, "body budget")
                entries.append((post["Sequence"], account["tokenId"], post["Epoch"], body))
        entries.sort()
        need(len(entries) <= 2048 and all(p[0] == i for i, p in enumerate(entries, 1)), "records")
        nodes = sorted(hx(b) for b in engine["records"](proof, 260, 1024))
        frames["packet"] = [SCHEMA, headers, nodes, accounts, [row[1:] for row in entries]]

    points = [point] if point != height else []
    replay = engine["replay"](raw, terminal, lock, height, tip, points, observe=sample)
    need(frames[height] == frames[point], "program change")
    # Arrays only. Compact, canonical and unambiguous across both languages.
    def encode(item):
        return json.dumps(item, ensure_ascii=False, separators=(",", ":")).encode()
    binding = digest(encode([SCHEMA, frames[height]]))
    encoded = encode(frames["packet"]) + b"\n"
    need(len(encoded) <= 8 << 20, "frame budget")
    return encoded, binding, replay


def invoke(argv):
    mode, program, n, tip, p, earlier, destination, *parts = argv
    need(re.fullmatch(r"[1-9][0-9]{0,3}", n) and re.fullmatch(r"[1-9][0-9]{0,3}", p), "height")
    end, at = int(n), int(p)
    need(5 <= at <= end <= 4096 and (at == end) == (earlier == "-"), "earlier paths required")
    lock = read(program, 1 << 20)
    if mode == "ordinary":
        raw, witness = ordinary["reconstruct"](ordinary["read_parts"](parts), lock, end, tip)
    else:
        need(mode == "range" and len(parts) == 2, "archive format")
        raw, witness = read(parts[0], 16 << 20), read(parts[1], 2 << 20)
    paths = None if earlier == "-" else read(earlier, 2 << 20)
    data, binding, _ = export(raw, witness, lock, end, tip, at, paths)
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW
    with os.fdopen(os.open(destination, flags, 0o600), "wb") as output:
        output.write(data)
        output.flush()
        os.fsync(output.fileno())
    return dict(scope="LOCAL_EXPORT_ONLY", point=at, height=end, bytes=len(data),
                programBinding=binding, authenticationEstablished=False,
                independentRetentionEstablished=False)


if __name__ == "__main__":
    try:
        report = invoke(sys.argv[1:])
    except Exception:
        sys.exit("INCOMPLETE. Check the original capture, height, matching paths and a new private output file.")
    print(json.dumps(report, indent=2))
