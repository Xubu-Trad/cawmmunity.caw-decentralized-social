"""Offline recovery from ordinary full blocks and account proofs, using EELS only.

The JSON stream is untrusted. No provider-supplied target, post, receipt, code,
balance label, directory index or expected answer selects the history.
"""
import json
from pathlib import Path
import re
import runpy
import sys

from ethereum.crypto.hash import keccak256 as keccak
from ethereum.forks.cancun.blocks import Block
from ethereum.forks.cancun.transactions import decode_transaction, encode_transaction, recover_sender
from ethereum.merkle_patricia_trie import Trie, root, trie_set
from ethereum_rlp import rlp
from ethereum_rlp.exceptions import RLPException
from ethereum_types.numeric import Uint

engine = runpy.run_path(str(Path(__file__).with_name("independent.py")))
need = engine["need"]
digest = engine["digest"]
read_file = engine["read_file"]
hx = engine["as_hex"]
MAX_RECORD = 1 << 20


class Missing(ValueError):
    def __init__(self, kind, position):
        super().__init__(f"missing valid {kind} {position}")
        self.kind, self.position = kind, position


def scalar(s, bits=256):
    need(isinstance(s, str) and 3 <= len(s) <= bits // 4 + 2
         and re.fullmatch(r"0x(0|[1-9a-f][0-9a-f]*)", s), "quantity")
    return Uint(int(s, 16))


def data(s, size=None, limit=1024):
    need(isinstance(s, str) and len(s) <= 2 + 2 * limit and (size is None or len(s) == 2 + 2 * size)
         and re.fullmatch(r"0x(?:[0-9a-fA-F]{2})*", s), "data")
    return bytes.fromhex(s[2:])


def fields(pairs):
    need(len(pairs) <= 128, "object size")
    out = dict(pairs)
    need(len(out) == len(pairs), "duplicate field")
    return out


def reject(_):
    raise ValueError("unexpected number")


def record(raw):
    need(0 < len(raw) <= MAX_RECORD, "JSON record size")
    x = json.loads(raw.decode("utf8"), object_pairs_hook=fields, parse_float=reject, parse_constant=reject)
    need(isinstance(x, dict), "one record per line")
    if "jsonrpc" in x or "result" in x:
        need(set(x) == {"jsonrpc", "id", "result"} and x["jsonrpc"] == "2.0"
             and type(x["id"]) in (int, str) and isinstance(x["result"], dict), "response")
        x = x["result"]
    return x


def read_parts(paths):
    """Read one JSON result per line, optionally in a JSON-RPC response envelope."""
    need(0 < len(paths) <= 64, "number of files")
    length = seen = 0
    for path in paths:
        body = read_file(path, 32 << 20)
        length += len(body)
        need(length <= 64 << 20 and body.count(b"\n") <= 8704, "total bytes or lines")
        for line in body.split(b"\n"):
            if line in (b"", b"\r"):
                continue
            seen += 1
            need(seen <= 8704, "record count")
            yield record(line)


def transaction(t, i, block, number):
    # Only EIP-1559 transactions are used by these two Cancun trials.
    need(t["type"] == "0x2" and scalar(t["chainId"]) == engine["CHAIN"]
         and scalar(t["transactionIndex"], 64) == i and scalar(t["blockNumber"], 64) == number
         and data(t["blockHash"], 32) == block, "position or chain")
    v = scalar(t.get("yParity", t.get("v")))
    need(v in (0, 1) and ("v" not in t or scalar(t["v"]) == v), "parity")
    need(t["accessList"] == [], "trial access list")
    body = (scalar(t["chainId"]), scalar(t["nonce"], 64), scalar(t["maxPriorityFeePerGas"]),
            scalar(t["maxFeePerGas"]), scalar(t["gas"], 64),
            b"" if t["to"] is None else data(t["to"], 20), scalar(t["value"]),
            data(t["input"], limit=131072), (), v, scalar(t["r"]), scalar(t["s"]))
    packet = b"\x02" + rlp.encode(body)
    need(keccak(packet) == data(t["hash"], 32), "transaction hash")
    item = decode_transaction(packet)
    need(encode_transaction(item) == packet and recover_sender(item) == data(t["from"], 20), "origin")
    return packet


def encode_block(b, n, wanted):
    need(scalar(b["number"], 64) == n and data(b["hash"], 32) == wanted, "height or fork")
    need(b["withdrawals"] == [] and b["uncles"] == [] and isinstance(b["transactions"], list)
         and len(b["transactions"]) <= 128, "block profile")
    need(all(b.get(k) is None for k in ("requestsHash", "blockAccessListHash", "slotNumber")), "fork")
    h = (data(b["parentHash"], 32), data(b["sha3Uncles"], 32), data(b["miner"], 20),
         data(b["stateRoot"], 32), data(b["transactionsRoot"], 32), data(b["receiptsRoot"], 32),
         data(b["logsBloom"], 256), scalar(b["difficulty"]), Uint(n), scalar(b["gasLimit"], 64),
         scalar(b["gasUsed"], 64), scalar(b["timestamp"], 64), data(b["extraData"], limit=32),
         data(b["mixHash"], 32), data(b["nonce"], 8), scalar(b["baseFeePerGas"]),
         data(b["withdrawalsRoot"], 32), scalar(b["blobGasUsed"], 64), scalar(b["excessBlobGas"], 64),
         data(b["parentBeaconBlockRoot"], 32))
    need(keccak(rlp.encode(h)) == wanted, "header")
    need(h[1] == keccak(rlp.encode(())) and h[16] == root(Trie(secured=False, default=None)),
         "empty lists")
    transactions = Trie(secured=False, default=None)
    packets = []
    for i, t in enumerate(b["transactions"]):
        tx = transaction(t, i, wanted, n)
        trie_set(transactions, rlp.encode(Uint(i)), tx)
        packets.append(tx)
    need(root(transactions) == h[4], "transactions root")
    raw = rlp.encode((h, tuple(packets), (), ()))
    need(len(raw) <= MAX_RECORD and rlp.encode(rlp.decode_to(Block, raw)) == raw, "canonical block")
    return raw, h[0]


def proof_nodes(p, target, state_root):
    need(data(p["address"], 20) == target and p["storageProof"] == [], "proof type")
    path = p["accountProof"]
    need(isinstance(path, list) and 0 < len(path) <= 64, "proof depth")
    raw = [data(x, limit=8192) for x in path]
    need(all(raw) and len(raw) == len(set(raw)), "unique nodes")
    proof = engine["AccountNodes"](b"".join(raw))
    leaf = proof.open(state_root, target)
    expected = rlp.encode((scalar(p["nonce"], 64), scalar(p["balance"]),
                           data(p["storageHash"], 32), data(p["codeHash"], 32)))
    need(leaf == expected and len(proof.seen) == len(raw), "proof labels or padding")
    return raw


def first_checked(rows, verify, kind, position):
    # A valid record from a second source can replace a damaged answer, but
    # a failure must never produce a guessed field, zero balance or short read.
    for row in rows:
        try:
            return verify(row)
        except (KeyError, ValueError, TypeError, IndexError, OverflowError, RLPException):
            continue
    raise Missing(kind, position)


def reconstruct(records, lock, height, tip, plan=False):
    need(not sys.flags.optimize and digest(lock) == engine["LOCK"], "program lock")
    need(type(height) is int and 5 <= height <= 4096 and re.fullmatch("0x[0-9a-f]{64}", tip), "pin")
    by_number, proofs = {}, []
    for row in records:
        if "number" in row:
            n = int(scalar(row["number"], 64))
            need(1 <= n <= height, "range")
            copies = by_number.setdefault(n, [])
            need(len(copies) < 16, "candidate count")
            copies.append(row)
        else:
            need("accountProof" in row and len(proofs) < 64, "proof record")
            proofs.append(row)
    want, chain, total = data(tip, 32), [], 0
    for n in range(height, 0, -1):
        packet, want = first_checked(by_number.get(n, ()), lambda row: encode_block(row, n, want),
                                     "block", n)
        total += len(packet)
        need(total <= 16 << 20, "history bound")
        chain.append(packet)
    raw = b"".join(reversed(chain))
    blocks = engine["decode_chain"](raw, height, tip)
    _, targets = engine["empty_state"](blocks, json.loads(lock))
    state_root = blocks[-1][0].header.state_root
    if plan:
        need(not proofs, "give only blocks to plan")
        return dict(scope="UNEXECUTED_REQUEST", height=height, stateRoot=hx(state_root),
                    targets=list(map(hx, targets)), slots=[], terminalHash=tip)
    nodes = set()
    for i, address in enumerate(targets, 1):
        items = first_checked(proofs, lambda p: proof_nodes(p, address, state_root), "account proof", i)
        nodes.update(items)
    witness = b"".join(sorted(nodes))
    need(0 < len(witness) <= 2 << 20, "witness bound")
    return raw, witness


def summary(recovered):
    """No addresses, usernames, public keys, transaction bodies or filesystem paths."""
    views = []
    for v in recovered["views"]:
        sha = digest(json.dumps(v, sort_keys=True, separators=(",", ":")).encode())
        views.append(dict(height=v["height"], sha256=sha))
    return dict(scope="LOCAL_EELS_ORDINARY_ARCHIVE", blocksSha256=recovered["blocksSha256"],
                nodesSha256=recovered["nodesSha256"], accountViews=views,
                directProofHeight=views[-1]["height"], provedContracts=recovered["terminalAccountsProved"],
                earlierAccountsProved=0, zeroOmittingStorage="INTERNAL_COMPARISON_ONLY",
                usesGeth=False, usesApplication=False, usesProviderReceipts=False,
                fullWorldState=False, independentCustodyEstablished=False,
                authenticatedTipEstablished=False, signingAuthorityRecovered=False,
                nativeSignatureRecheck=False, publicFinality=False)


def run(argv):
    need(len(argv) >= 6, "arguments")
    mode, path, n, tip, at, *parts = argv
    need(mode in ("plan", "report", "name") and re.fullmatch("[1-9][0-9]{0,3}", n), "mode")
    height = int(n)
    earlier = [] if at == "-" else [int(k) for k in at.split(",")]
    need(earlier == sorted(set(earlier)) and len(earlier) <= 16
         and all(4 < k < height for k in earlier), "checkpoints")
    lock = read_file(path, 1 << 20)
    if mode == "plan":
        need(not earlier, "terminal only")
        return reconstruct(read_parts(parts), lock, height, tip, plan=True)
    raw, witness = reconstruct(read_parts(parts), lock, height, tip)
    result = engine["replay"](raw, witness, lock, height, tip, earlier)
    report = summary(result)
    if mode == "name":
        # Never pass the selection to an archive or leave it in process arguments.
        # Missing names can be legitimate before registration, not a zero balance.
        query = sys.stdin.buffer.read(66)
        need(re.fullmatch(rb"[a-z0-9]{1,64}\n?", query), "name")
        handle = query.rstrip(b"\n").decode("ascii")
        need(handle in result["views"][-1]["names"], "not registered by tip")
        report["privateHistory"] = [dict(height=v["height"], account=v["names"].get(handle),
                                         basis="TERMINAL_ACCOUNT_PATHS" if v["height"] == height
                                         else "DERIVED_BY_REPLAY") for v in result["views"]]
    return report


if __name__ == "__main__":
    try:
        answer = run(sys.argv[1:])
    except Missing as exc:
        sys.exit("INCOMPLETE. " + str(exc))
    except Exception:
        sys.exit("INCOMPLETE. Check the archive profile, external end hash, complete records and program lock.")
    print(json.dumps(answer, indent=2, ensure_ascii=True))
