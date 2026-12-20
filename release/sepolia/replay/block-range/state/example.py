"""Build two entirely invented storage examples with Ethereum's Python trie.

No trial input, live chain, transaction creation or signing. The synthetic
headers purposely omit a valid preceding chain, execution and finality.
"""
import json
import os
from pathlib import Path
import runpy
import sys

from ethereum.merkle_patricia_trie import Trie, root, trie_set
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

engine = runpy.run_path(str(Path(__file__).resolve().parents[1] / "eels" / "independent.py"))
word, mapping, digest = engine["word"], engine["mapping"], engine["digest"]
hash32, hx, need = engine["keccak"], engine["as_hex"], engine["need"]
SCHEMA = "caw/local-storage/1"
ROLES = [hash32(b"imaginary program " + word(i)) for i in range(4)]
OWNER = [hash32(b"imaginary owner " + word(i))[-20:] for i in range(3)]


def addresses():
    # This example has a single branch for the world state. All four paths
    # have a distinct leading nibble. EELS recomputes the root independently.
    picks = {}
    for i in range(256):
        addr = hash32(b"imaginary contract " + word(i))[-20:]
        picks.setdefault(hash32(addr)[0] >> 4, addr)
        if len(picks) == 4:
            return list(picks.values())
    raise ValueError("addresses")


def test_world(roles, epoch):
    a, b = hash32(b"mist"), hash32(b"fern")
    old = int.from_bytes(OWNER[0], "big")
    author = int.from_bytes(OWNER[epoch - 1], "big")
    other = int.from_bytes(OWNER[2], "big")
    registry = {mapping(a, 2): author, mapping(a, 8): epoch,
                mapping(b, 2): other, mapping(b, 8): 1}
    # Two deposits. The left branch gets floor((7*3+2)/5) = 4 units.
    # The right receives three. The credit and reward figures overlap.
    packed = lambda level, pos: hash32(word(pos) + mapping(word(level), 9))
    plus = lambda key, n: word(int.from_bytes(key, "big") + n)
    pool = {mapping(a, 1): 21, mapping(b, 1): 12, mapping(a, 2): 3, mapping(b, 2): 2,
            mapping(a, 3): 4, mapping(a, 4): 9, word(5): 40, word(6): 5, word(7): 2,
            mapping(a, 8): 0, mapping(b, 8): 1, word(10): 1, word(11): 1,
            packed(0, 0): 3, packed(0, 1): 2, packed(1, 0): (7 << 128) | 5,
            plus(packed(1, 0), 1): 2}
    program = int.from_bytes(roles[2], "big")
    token = {mapping(word(program), 0): 45}
    body = "A light in the valley. 灯"
    post = hash32(word(11155111) + word(program) + word(1) + a + word(1) + hash32(body.encode()))
    at = mapping(post, 12)
    pool.update({at: int.from_bytes(a, "big"), plus(at, 1): old, plus(at, 2): 1})
    return world(roles, token, registry, pool, [[hx(a), "1", body]])


def world(roles, token, registry, pool, entries, *, wallet_cells=None):
    db = Trie(secured=True, default=None)
    branch = [b""] * 17
    accounts, nodes = [], []
    for addr, code, cells in zip(roles, ROLES, [token, registry, pool, wallet_cells or {}], strict=True):
        store = Trie(secured=True, default=None)
        for key, value in cells.items():
            trie_set(store, key, rlp.encode(Uint(value)))
        account = rlp.encode((Uint(1), Uint(0), root(store), code))
        trie_set(db, addr, account)
        path = hash32(addr)
        leaf = rlp.encode((bytes([48 + (path[0] & 15)]) + path[1:], account))
        branch[path[0] >> 4] = hash32(leaf)
        nodes.append(hx(leaf))
        accounts.append([hx(addr), hx(code), sorted([hx(hash32(k)), hex(v)] for k, v in cells.items())])
    top = rlp.encode(branch)
    need(hash32(top) == root(db), "world trie")
    nodes.append(hx(top))
    return root(db), [SCHEMA, [], sorted(nodes), accounts, entries]


def build():
    roles = addresses()
    previous = hash32(b"fictional prefix")
    zero = bytes(32)
    packets = []
    for epoch in (1, 2):
        state, frame = test_world(roles, epoch)
        n = epoch + 6
        header = (previous, hash32(rlp.encode(())), bytes(20), state, zero, zero,
                  bytes(256), Uint(0), Uint(n), Uint(10000000), Uint(0),
                  Uint(1900000000 + n), b"SYNTHETIC TEST", zero, bytes(8), Uint(1),
                  zero, Uint(0), Uint(0), zero)
        raw = rlp.encode(header)
        previous = hash32(raw)
        packets.append(frame)
        for packet in packets:
            packet[1].append(list(map(hx, rlp.decode(raw))))
    def encode(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()
    controls = dict(scope="INVENTED_TRIE_EXAMPLE", end=8, tip=hx(previous),
                    binding=digest(encode([SCHEMA, [row[:2] for row in packets[0][3]]])))
    return {"before.json": encode(packets[0]), "after.json": encode(packets[1]),
            "pins.json": encode(controls)}


if __name__ == "__main__":
    base = Path(sys.argv[1])
    os.mkdir(base, mode=0o700)
    for filename, raw in build().items():
        with (base / filename).open("xb") as f:
            f.write(raw + b"\n")
