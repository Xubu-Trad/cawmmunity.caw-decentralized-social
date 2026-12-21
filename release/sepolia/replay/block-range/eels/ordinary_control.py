"""Local path control. NEVER a source for a witnessed recovery.

Replay these two retained test cases under the pinned Cancun implementation.
Keep the original transactions and prove that the original receipts still
match. Calculate ordinary storage without replacing historical world roots
in their files. All new headers carry a conspicuous practice marker. The
sender balances for gas come from independent.empty_state, not a genesis
proof. No signed body is written to the derived directory.
"""
from dataclasses import replace
import json
import os
from pathlib import Path
import runpy
import sys

from ethereum import merkle_patricia_trie as mpt
from ethereum.state_mpt import state_root
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

here = Path(__file__).resolve().parent
projection = runpy.run_path(str(here / "receipt_projection.py"))
e = projection["e"]
read, need, hx, keccak = (e[k] for k in ("read_file", "need", "as_hex", "keccak"))
marker = b"CAW/DERIVED-PRACTICE/1"


def storage(state, address):
    trie = state._storage_tries.get(address)
    return mpt.root(trie if trie is not None else mpt.Trie(secured=True, default=None))


def account_path(obj, address, expected):
    # The pinned execution-specs package hashes internal nodes. Reopen only
    # nodes on this account path, then verify the complete path separately.
    key = bytes(e["nibble_path"](keccak(address)))
    need(key in obj, "absent account")
    nodes, pos = [], 0
    for _ in range(65):
        node = mpt.patricialize(obj, Uint(pos))
        if isinstance(node, mpt.BranchNode):
            fields = list(node.subnodes) + [node.value]
            pos += 1
            child = fields[key[pos-1]]
        elif isinstance(node, mpt.ExtensionNode):
            fields = [mpt.nibble_list_to_compact(node.key_segment, False), node.subnode]
            pos += len(node.key_segment)
            child = fields[1]
        else:
            need(isinstance(node, mpt.LeafNode), "unrecognized node")
            fields = [mpt.nibble_list_to_compact(node.rest_of_key, True), node.value]
            child = None
        raw = rlp.encode(fields)
        need(keccak(raw) == expected and len(raw) >= 32, "account node")
        nodes.append(hx(raw))
        if child is None:
            return nodes
        need(pos <= len(key), "account path")
        obj = {k: v for k, v in obj.items() if k[:pos] == key[:pos]}
        expected = child
    raise ValueError("depth")


def paths(state, addresses, root):
    obj = mpt._prepare_trie(state._main_trie, lambda a: storage(state, a))
    proofs, tables, all_nodes = [], [], set()
    for addr in addresses:
        leaf = state.get_account_optional(addr)
        nodes = account_path(obj, addr, root)
        proof = dict(address=hx(addr), codeHash=hx(leaf.code_hash), storageHash=hx(storage(state, addr)),
                     balance=hex(int(leaf.balance)), nonce=hex(int(leaf.nonce)),
                     accountProof=nodes, storageProof=[])
        projection["lib"]["proof_nodes"](proof, addr, root)
        all_nodes.update(nodes)
        trie = state._storage_tries.get(addr)
        pairs = sorted([hx(keccak(k)), hex(int(v))] for k, v in (trie._data if trie else {}).items())
        need(len(pairs) <= 4096 and all(int(v, 16) > 0 for _, v in pairs), "noncanonical storage")
        tables.append([hx(addr), hx(leaf.code_hash), pairs])
        proofs.append(proof)
    return proofs, sorted(all_nodes), tables


def derive(side, raw, nodes, lock):
    need(not sys.flags.optimize and side in ("first", "second"), "local case")
    source = json.loads(read(here / "results" / (side + ".json"), 16384))
    need(e["digest"](raw) == source["blocksSha256"] and e["digest"](nodes) == source["nodesSha256"]
         and e["digest"](lock) == e["LOCK"], "historical input differs")
    tip = source["terminalHash"]
    original = e["replay"](raw, nodes, lock, 170, tip, [], custody_profile="retained-zero")
    blocks = e["decode_chain"](raw, 170, tip)
    state, addresses = e["empty_state"](blocks, json.loads(lock))
    history = [e["GENESIS"]]
    headers, receipts, frames, rerun = [], [], {}, []
    for n, (original_block, old_hash) in enumerate(blocks, 1):
        header = replace(original_block.header, parent_hash=history[-1], extra_data=marker)
        block = replace(original_block, header=header)
        execution = e["execute"](block, state, history)
        header = replace(header, state_root=state_root(state))
        block = replace(block, header=header)
        identifier = keccak(rlp.encode(header))
        need(identifier != old_hash and header.state_root != original_block.header.state_root,
             "derived world must stay distinct")
        history.append(identifier)
        rerun.append(rlp.encode(block))
        headers.append(projection["header"](block, identifier))
        batch = projection["receipt_rows"](block, identifier, execution)
        if batch:
            receipts.append(batch)
        if n in (97, 170):
            proofs, group, cells = paths(state, addresses, header.state_root)
            wire = [hx(v) for v in rlp.decode(rlp.encode(header))]
            frames[n] = ["caw/derived-practice/1", [wire], group, cells]

    # Repeat against the new terminal accounts with the ordinary policy.
    terminal = b"".join(bytes.fromhex(b[2:]) for b in frames[170][2])
    check = e["replay"](b"".join(rerun), terminal, lock, 170, hx(history[-1]), [], custody_profile="canonical")
    need(len(original["views"]) == len(check["views"]) == 166, "all heights")
    for saved, replayed in zip(original["views"], check["views"], strict=True):
        need(saved["head"] != replayed["head"] and
             {**saved, "head": replayed["head"]} == replayed, "derived outcomes diverge")
    need(sum(map(len, receipts)) == 29 and len(proofs) == 4, "missing results")
    return headers, receipts, proofs, frames


def main(args):
    side, bodies, proofs, dest = args
    root = Path(dest)
    need(root.is_absolute() and root.parent.resolve() == root.parent and
         root.parent.stat().st_uid == os.geteuid() and root.parent.stat().st_mode & 0o077 == 0,
         "private test workspace")
    lock = read(here.parents[2] / "funded-build.json", 1 << 20)
    blocks, batches, accounts, frames = derive(side, read(bodies, 16 << 20), read(proofs, 2 << 20), lock)
    os.umask(0o077)
    root.mkdir(mode=0o700)
    def save(name, rows):
        with (root / name).open("x", encoding="utf8") as stream:
            for row in rows:
                stream.write(json.dumps(row, separators=(",", ":")) + "\n")
    save("blocks.ndjson", blocks)
    save("receipts.ndjson", batches)
    save("proofs.ndjson", accounts)
    for height, frame in frames.items():
        save(str(height) + ".json", [frame])
    return dict(scope="SYNTHETIC_STORAGE_CONTROL", source=side, transactions=29, blocks=170, heights=166,
                bodiesExported=False, historicalWorldRoot=False, eligibleForWitness=False)


if __name__ == "__main__":
    try:
        result = main(sys.argv[1:])
    except Exception:
        sys.exit("INCOMPLETE. Check locked rehearsal records, execution and the private destination.")
    print(json.dumps(result, separators=(",", ":")))
