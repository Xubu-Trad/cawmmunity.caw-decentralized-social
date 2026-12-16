"""Reopen a withheld earlier proof below a trusted end without reading any saved result."""
import json
from pathlib import Path
import runpy
import sys

from ethereum.forks.cancun.transactions import decode_transaction, encode_transaction
from ethereum.merkle_patricia_trie import Trie, root, trie_set
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

reader = runpy.run_path(str(Path(__file__).with_name("independent.py")))
need = reader["need"]
digest = reader["digest"]
read_file = reader["read_file"]


def prefix(block_file, earlier_nodes, lock, height, tip, at, name=None):
    need(5 <= at < height <= 4096, "prefix height")
    raw = read_file(block_file, 16 << 20)
    # Authenticate the earlier header through the whole parent sequence. Even
    # bodies beyond the target must match their committed transaction tries.
    chain = reader["decode_chain"](raw, height, tip)
    for block, _ in chain[at:]:
        trie = Trie(secured=False, default=None)
        for i, tx in enumerate(block.transactions):
            trie_set(trie, rlp.encode(Uint(i)), encode_transaction(decode_transaction(tx)))
        need(root(trie) == block.header.transactions_root, "later transaction root")
        need(root(Trie(secured=False, default=None)) == block.header.withdrawals_root,
             "later withdrawal root")
    focus = b"".join(rlp.encode(block) for block, _ in chain[:at])
    earlier_hash = reader["as_hex"](chain[at - 1][1])
    result = reader["replay"](focus, read_file(earlier_nodes, 2 << 20), read_file(lock, 1 << 20),
                              at, earlier_hash, [], name)
    view, = result["views"]
    return dict(scope="LOCAL_DIRECT_EARLIER_PROOF", anchor=tip, height=at, head=earlier_hash,
                blocksSha256=digest(raw), earlierProofSha256=result["nodesSha256"],
                sha256=digest(json.dumps(view, sort_keys=True, separators=(",", ":")).encode()),
                nameChecked=name is not None, contractsMatched=result["terminalAccountsProved"],
                receipts=view["transactions"], laterBodyCommitments=height-at,
                laterExecutionChecked=False, fullWorldState=False, publicFinality=False)


if __name__ == "__main__":
    try:
        blocks, nodes, program, height, end, at, *query = sys.argv[1:]
        need(len(query) <= 1, "arguments")
        answer = prefix(blocks, nodes, program, int(height), end, int(at), *query)
    except Exception:
        sys.exit("INCOMPLETE. Check the end hash, earlier account proof, build, query and complete range.")
    print(json.dumps(answer, indent=2))
