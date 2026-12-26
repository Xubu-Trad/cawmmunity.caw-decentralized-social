"""Authenticated account preimages and bounded Ethereum trie replacement."""
from dataclasses import dataclass

import rlp
from trie import HexaryTrie
from trie.exceptions import MissingTrieNode
from trie.utils.nibbles import decode_nibbles, encode_nibbles

from common import EMPTY_TRIE, Rejected, decode_rlp, fields, hx, keccak, number, quantity, raw, require
from transition import derive


@dataclass(frozen=True)
class Account:
    nonce: int
    balance: int
    storage_root: bytes
    code_hash: bytes

    def rlp_bytes(self):
        return rlp.encode([self.nonce, self.balance, self.storage_root, self.code_hash])


def _decode_account(value):
    parts = decode_rlp(value)
    require(type(parts) is list and len(parts) == 4 and all(type(i) is bytes for i in parts),
            "ACCOUNT_RLP_SHAPE")
    require(len(parts[2]) == len(parts[3]) == 32, "ACCOUNT_ROOT_OR_CODE_LENGTH")
    account = Account(number(parts[0], 64), number(parts[1]), parts[2], parts[3])
    require(value == account.rlp_bytes(), "NONCANONICAL_ACCOUNT_RLP")
    return account


def _merge(db, node, value):
    require(node not in db or db[node] == value, "CONFLICTING_PROOF_NODE")
    db[node] = value


def _proof_db(nodes):
    require(type(nodes) is list and 0 < len(nodes) <= 65, "WITNESS_NODE_COUNT")
    db = {}
    for text in nodes:
        data = raw(text, maximum=1024)
        node = decode_rlp(data)
        require(type(node) is list and len(node) in (2, 17), "PROOF_NODE_SHAPE")
        h = keccak(data)
        require(h not in db, "DUPLICATE_PROOF_NODE")
        _merge(db, h, data)
    return db


def authenticate(root, witnesses):
    require(type(witnesses) is list and len(witnesses) == 3, "WITNESS_ACCOUNT_COUNT")
    accounts, all_nodes = {}, {}
    for item in witnesses:
        fields(item, "proof code", "WITNESS_FIELDS")
        rpc = item["proof"]
        fields(rpc, "address balance codeHash nonce storageHash accountProof storageProof",
               "ACCOUNT_PROOF_FIELDS")
        address = raw(rpc["address"], 20)
        require(address not in accounts, "DUPLICATE_ACCOUNT")
        require(rpc["storageProof"] == [], "UNSUPPORTED_STORAGE_PROOF")
        db = _proof_db(rpc["accountProof"])
        trie = HexaryTrie(db, root_hash=root)
        key = keccak(address)
        try:
            value = trie[key]
        except MissingTrieNode as exc:
            raise Rejected(f"MISSING_PROOF_NODE {hx(exc.missing_node_hash)}") from exc
        require(value, "EXISTING_WITNESSED_ACCOUNT_REQUIRED")
        require([rlp.encode(n) for n in trie.get_proof(key)] ==
                [raw(text) for text in rpc["accountProof"]], "PROOF_PATH_ORDER_OR_UNUSED_NODE")
        account = _decode_account(value)
        require((quantity(rpc["nonce"], 64), quantity(rpc["balance"]), raw(rpc["storageHash"], 32),
                 raw(rpc["codeHash"], 32)) ==
                (account.nonce, account.balance, account.storage_root, account.code_hash),
                "ACCOUNT_METADATA_MISMATCH")
        require(keccak(raw(item["code"])) == account.code_hash, "CODE_HASH_MISMATCH")
        accounts[address] = account
        for h, value in db.items():
            _merge(all_nodes, h, value)
    return accounts, all_nodes


def graph(root, db):
    """Inventory unresolved authenticated child references including nibble paths."""
    known, opaque, embedded = [], [], []

    def visit(ref, prefix):
        require(len(prefix) <= 64, "TRIE_PATH_LENGTH")
        if isinstance(ref, list):
            require(len(rlp.encode(ref)) < 32, "NONCANONICAL_EMBEDDED_NODE")
            node = ref
            embedded.append(prefix)
        elif ref == b"":
            return
        else:
            require(type(ref) is bytes and len(ref) == 32, "INVALID_TRIE_REFERENCE")
            if ref not in db:
                opaque.append({"path": prefix, "hash": hx(ref)})
                return
            known.append(hx(ref))
            node = decode_rlp(db[ref])
        if len(node) == 17:
            require(node[16] == b"", "UNSUPPORTED_BRANCH_VALUE")
            for idx, child in enumerate(node[:16]):
                visit(child, prefix + format(idx, "x"))
        else:
            require(len(node) == 2 and type(node[0]) is bytes and node[0], "TRIE_NODE_SHAPE")
            part = decode_nibbles(node[0])
            require(encode_nibbles(part) == node[0], "NONCANONICAL_HEX_PREFIX")
            if part and part[-1] == 16:
                require(len(prefix) + len(part) - 1 == 64 and type(node[1]) is bytes,
                        "INVALID_TRIE_LEAF")
            else:
                require(part and node[1] != b"", "INVALID_TRIE_EXTENSION")
                visit(node[1], prefix + "".join(format(n, "x") for n in part))

    if root != EMPTY_TRIE:
        visit(root, "")
    return {"known_hashes": sorted(set(known)), "opaque": opaque, "embedded_paths": embedded}


def commit(tx, context, witnesses, delta):
    """Re-derive and re-authenticate. A caller-supplied delta is only a consistency check."""
    root = raw(context["parent_state_root"], 32)
    accounts, db = authenticate(root, witnesses)
    require(delta.parent_root == root, "DELTA_PARENT_BINDING")
    require(len(delta.changes) == 3 and len({change.address for change in delta.changes}) == 3,
            "DELTA_ACCOUNT_SET")
    for change in delta.changes:
        require(accounts.get(change.address) == change.old, "DELTA_OLD_PREIMAGE_MISMATCH")
    require(delta == derive(tx, context, accounts), "UNAUTHORIZED_DELTA")
    trie = HexaryTrie(dict(db), root_hash=root)
    before = graph(root, db)
    rows = []
    try:
        for change in delta.changes:
            key = keccak(change.address)
            require(trie[key] == change.old.rlp_bytes(), "TRIE_OLD_PREIMAGE_MISMATCH")
            trie[key] = change.new.rlp_bytes()
            rows.append({"address": hx(change.address), "secure_key": hx(key),
                         "old_rlp": hx(change.old.rlp_bytes()), "new_rlp": hx(change.new.rlp_bytes()),
                         "old_nonce": change.old.nonce, "new_nonce": change.new.nonce,
                         "old_balance": change.old.balance, "new_balance": change.new.balance,
                         "storage_root": hx(change.old.storage_root), "code_hash": hx(change.old.code_hash)})
        for change in delta.changes:
            require(trie[keccak(change.address)] == change.new.rlp_bytes(), "TRIE_POSTIMAGE_MISMATCH")
    except MissingTrieNode as exc:
        raise Rejected(f"MISSING_TRIE_UPDATE_NODE {hx(exc.missing_node_hash)}") from exc
    after = graph(trie.root_hash, trie.db)
    require(before["opaque"] == after["opaque"], "OPAQUE_SUBTREE_CHANGED")
    return {"parent_root": hx(root), "transaction_post_state_root": hx(trie.root_hash),
            "changed_accounts": rows, "parent_trie": before, "updated_trie": after}
