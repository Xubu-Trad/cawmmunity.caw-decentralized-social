"""Invented event and trie exercise. No user material, keys, signed bytes or RPC.

Only world tries from height 11 model the expected holdings. No actual
transactions, execution, deployment or claim of a valid independent chain.
"""
import json
import os
from pathlib import Path
import runpy
import sys

from ethereum.merkle_patricia_trie import Trie, root, trie_set
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

src = Path(__file__).resolve().parents[1]
demo = runpy.run_path(str(src / "state" / "example.py"))
hx, k, word, mapping, need = (demo[n] for n in ("hx", "hash32", "word", "mapping", "need"))
fields = runpy.run_path(str(src / "eels" / "receipt_projection.py"))["fields"]
roles = demo["addresses"]()
asset, registry, pool, wallet = roles
old, new, other = demo["OWNER"]
zero = bytes(20)
unit = 10**18
issued = 2000000000000 * 10000 * unit
prefix = bytes.fromhex("881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92")
a, b = k(b"mist"), k(b"fern")
# The optional reading exercise keeps the ordinary public examples byte-identical.
# The photograph is the existing two-pixel image from test-post-media.mjs.
reading = __name__ == "__main__" and sys.argv[2:] == ["--reading"]
photo = "2b37f5746839d56543ef0ed9b76080956b532dcd58e72b84df303a574a80cc17"
bodies = ["A light in the valley. 灯", "دریچه‌ای رو به باغ"]
if reading:
    bodies = ["The light above the valley. 灯をともす\n[image:sha256:" + photo + "]",
              "↳ 0x" + "dc" * 32 + "\nدریچه‌ای رو به باغ"]
num = lambda x: int.from_bytes(x, "big")
tag = lambda s: k(s.encode())
padded = lambda x: bytes(12) + x


def post_id(index, token, text, epoch=1):
    return k(word(11155111) + padded(pool) + word(index) + token + word(epoch) + k(text.encode()))


ids = [post_id(i, token, body) for i, (token, body) in enumerate(zip([a, b], bodies), 1)]


later_body = "The lantern has changed hands. 引き継ぐ灯"
if reading:
    later_body += "\n[image:sha256:" + "fa" * 32 + "]"
later_id = post_id(3, a, later_body, 2)


def make_state(epoch, height=None):
    # Computed by hand, independently of the receiver. Both names publish.
    # The second owner likes the first post, paying 1,600 directly plus
    # 400 to the eligible stake. Only the first name changes hands.
    holder = old if epoch == 1 else (wallet if height else new)
    names = {mapping(a, 2): num(holder), mapping(a, 8): epoch,
             mapping(b, 2): num(other), mapping(b, 8): 1}
    slot = lambda level, pos: k(word(pos) + mapping(word(level), 9))
    account = {
        mapping(a, 1): 46500*unit, mapping(a, 2): 100*unit, mapping(a, 3): 1600*unit,
        mapping(b, 1): 47800*unit, mapping(b, 2): 200*unit, mapping(b, 4): 5000*unit,
        word(5): 99700*unit, word(6): 300*unit, word(7): 2, mapping(b, 8): 1,
        word(10): 1, word(11): 2, slot(0, 0): (5400*unit << 128) | (100*unit),
        slot(0, 1): 200*unit, slot(1, 0): 300*unit,
    }
    for post, token, author in zip(ids, [a, b], [old, other], strict=True):
        at = num(mapping(post, 12))
        account.update({word(at): num(token), word(at+1): num(author), word(at+2): 1})
    tokens = {mapping(padded(pool), 0): 100000*unit, word(2): issued,
              mapping(padded(asset), 0): issued - 100000*unit}
    posts = [[hx(a), "1", bodies[0]], [hx(b), "1", bodies[1]]]
    cells = {}
    if height is not None:
        # Hand-computed snapshots independent of both readers. The wallet
        # role receives unrelated tokens at 5. It takes the name at 12.
        # Its storage counter is proved only, never inferred from receipts.
        need(height in (11, 12, 13, 14), "view")
        change = {11: 0, 12: 0, 13: 2500, 14: -5000}[height]
        tokens.update({mapping(padded(wallet), 0): (12000-change)*unit,
                       mapping(padded(pool), 0): (100000+change)*unit,
                       mapping(padded(asset), 0): issued - 112000*unit})
        cells[word(0)] = {11: 1, 12: 1, 13: 3, 14: 4}[height]
        if height >= 13:
            # Deposit 2,500. Publishing settles 5,400 and costs 5,000.
            # The opposite leaf waits for its 5,000. At 14 withdraw 7,500.
            account.update({mapping(a, 1): (46900+change)*unit, mapping(a, 4): 5400*unit,
                            word(5): (99700+change)*unit, word(11): 3,
                            slot(0, 0): 100*unit, slot(0, 1): (5000*unit << 128) | (200*unit)})
            at = num(mapping(later_id, 12))
            account.update({word(at): num(a), word(at+1): num(wallet), word(at+2): 2})
            posts.append([hx(a), "2", later_body])
    return demo["world"](roles, tokens, names, account, posts, wallet_cells=cells)


def events(extended=False):
    move = tag("Transfer(address,address,uint256)")
    def coins(x, y, amount):
        return asset, [move, padded(x), padded(y)], word(amount)
    def handle(x, y, token):
        return registry, [move, padded(x), padded(y), token], b""
    def action(token, kind, amount, target=bytes(32), epoch=1):
        return (pool, [tag("Applied(uint256,uint256,uint8,uint256,bytes32,uint256)"), token],
                word(epoch) + word(kind) + word(amount*unit) + target + word(int(kind > 4)))
    def rewards(amount, eligible):
        return pool, [tag("PoolReward(uint256,uint256)")], word(amount*unit) + word(eligible*unit)
    def publish(i, token, owner):
        body = bodies[i].encode()
        return (pool, [tag("Publish(bytes32,uint256,address,uint256,string)"), ids[i], token, padded(owner)],
                word(1) + word(64) + word(len(body)) + body + bytes(-len(body) % 32))
    # One list per block and one list per success. None means a revert.
    blocks = [
        [[coins(zero, asset, issued)]], [[]], [[]], [[]],
        [[coins(asset, old, 50000*unit)], [coins(asset, other, 50000*unit)],
         [handle(zero, old, a)], [handle(zero, other, b)]],
        [[coins(old, pool, 50000*unit), action(a, 0, 50000)],
         [coins(other, pool, 50000*unit), action(b, 0, 50000)]],
        [[action(a, 2, 100)], [action(b, 2, 200)]],
        [[publish(0, a, old), rewards(5000, 200), action(a, 4, 5000)],
         [publish(1, b, other), rewards(5000, 100), action(b, 4, 5000)]],
        [[(pool, [tag("Paid(uint256,uint256,bool)"), a], word(1600*unit) + word(0)),
          rewards(400, 100), action(b, 5, 2000, ids[0])]],
        [None], [], [[handle(old, wallet if extended else new, a)]],
    ]
    if extended:
        blocks[4].append([coins(asset, wallet, 12000*unit)])
        text = later_body.encode()
        publication = (pool, [tag("Publish(bytes32,uint256,address,uint256,string)"),
                              later_id, a, padded(wallet)],
                       word(2) + word(64) + word(len(text)) + text + bytes(-len(text) % 32))
        blocks.extend([
            [[coins(wallet, pool, 2500*unit), action(a, 0, 2500, epoch=2)],
             [publication, rewards(5000, 200), action(a, 4, 5000, epoch=2)]],
            [[coins(pool, wallet, 7500*unit), action(a, 1, 7500, epoch=2)]],
        ])
    return blocks


def bloom_of(logs):
    bits = 0
    for address, topics, _ in logs:
        for item in [address, *topics]:
            digest = k(item)
            for i in (0, 2, 4):
                bits |= 1 << (num(digest[i:i+2]) % 2048)
    return bits


def block_at(n, previous, state, batches):
    trie = Trie(secured=False, default=None)
    receipts, gas, bloom = [], 0, 0
    for i, row in enumerate(batches):
        gas += 500000
        status = int(row is not None)
        logs = row or []
        kind = (n + i) % 3
        bits = bloom_of(logs)
        bloom |= bits
        raw = bits.to_bytes(256, "big")
        payload = rlp.encode((Uint(status), Uint(gas), raw, logs))
        trie_set(trie, rlp.encode(Uint(i)), (bytes([kind]) if kind else b"") + payload)
        receipts.append(dict(blockNumber=hex(n), transactionIndex=hex(i), type=hex(kind),
                             status=hex(status), cumulativeGasUsed=hex(gas), logsBloom=hx(raw),
                             logs=[dict(address=hx(x), topics=list(map(hx, y)), data=hx(z))
                                   for x, y, z in logs]))
    empty = k(rlp.encode(b""))
    dummy = k(b"no transaction proof" + word(n))
    header = (previous, k(rlp.encode(())), zero, state, dummy if receipts else empty, root(trie),
              bloom.to_bytes(256, "big"), Uint(0), Uint(n), Uint(30000000), Uint(gas),
              Uint(1900000000 + n), b"INVENTED", bytes(32), bytes(8), Uint(1),
              empty, Uint(0), Uint(0), bytes(32))
    raw = rlp.encode(header)
    identifier, values = k(raw), list(map(hx, rlp.decode(raw)))
    obj = dict(zip(fields, values, strict=True))
    for i in (7, 8, 9, 10, 11, 15, 17, 18):
        obj[fields[i]] = hex(num(bytes.fromhex(values[i][2:])))
    obj.update(hash=hx(identifier), uncles=[], withdrawals=[],
               transactions=[hx(k(dummy + word(i))) for i in range(len(receipts))])
    for rec in receipts:
        rec.update(blockHash=hx(identifier))
    return identifier, values, obj, receipts


def paths(frame):
    nodes = [bytes.fromhex(x[2:]) for x in frame[2]]
    top = next(x for x in nodes if len(rlp.decode(x)) == 17)
    for address, code, _ in frame[3]:
        idx = k(bytes.fromhex(address[2:]))[0] >> 4
        leaf = next(x for x in nodes if k(x) == rlp.decode(top)[idx])
        storage = rlp.decode(rlp.decode(leaf)[1])[2]
        yield dict(address=address, codeHash=code, storageHash=hx(storage), nonce="0x1", balance="0x0",
                   accountProof=[hx(top), hx(leaf)], storageProof=[])


def build(extended=False):
    previous, blocks, receipts, frames = prefix, [], [], []
    for n, batches in enumerate(events(extended), 1):
        state = k(b"unmodeled" + word(n))
        if n >= 11:
            state, frame = make_state(min(n - 10, 2), n if extended else None)
            frames.append(frame)
        previous, header, obj, batch = block_at(n, previous, state, batches)
        for f in frames:
            f[1].append(header)
        blocks.append(obj)
        receipts.append(batch)
    def encode(o):
        return json.dumps(o, separators=(",", ":"), ensure_ascii=False).encode()
    pins = dict(scope="INVENTED_RECEIPT_EXAMPLE", tip=hx(previous), end=len(blocks),
                binding=demo["digest"](encode([frames[1][0], [r[:2] for r in frames[1][3]]])))
    lines = lambda rows: b"\n".join(map(encode, rows))
    labels = ["before", "after", "published", "withdrawn"]
    return {**{labels[i] + ".json": encode(f) for i, f in enumerate(frames)},
            "pins.json": encode(pins), "blocks.ndjson": lines(blocks),
            "receipts.ndjson": lines(receipts), "proofs.ndjson": lines(paths(frames[-1]))}


if __name__ == "__main__":
    need(len(sys.argv) == 2 or (len(sys.argv) == 3 and sys.argv[2] in ("--extended", "--reading")), "arguments")
    out = Path(sys.argv[1])
    os.mkdir(out, mode=0o700)
    for filename, raw in build(len(sys.argv) == 3).items():
        with (out / filename).open("xb") as f:
            f.write(raw + b"\n")
