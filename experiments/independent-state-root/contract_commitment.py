"""Authenticated account and storage reconstruction for the restricted contract lane."""
from dataclasses import dataclass, replace

import rlp
from trie import HexaryTrie
from trie.exceptions import MissingTrieNode

from common import (EMPTY_CODE, EMPTY_TRIE, Rejected, decode_rlp, fields, hx, keccak, number,
                    quantity, raw, require, uint)
from commitment import _merge, _proof_db, authenticate, graph
from contract_context import participants
from london_contract import Execution, INTRINSIC, execute
from transition import Change


@dataclass(frozen=True)
class WitnessedState:
    accounts: dict
    accounts_db: dict
    code: bytes
    slots: dict
    storage_db: dict


@dataclass(frozen=True)
class ContractDelta:
    execution: Execution
    total_fee: int
    base_fee_burn: int
    beneficiary_tip: int
    # Account replacements before the derived storage commitment is inserted.
    accounts: tuple


def slot_key(slot):
    return keccak(slot.to_bytes(32, "big"))


def slot_value(value):
    if not value:
        return 0
    scalar = number(decode_rlp(value))
    require(scalar > 0 and rlp.encode(scalar) == value, "NONCANONICAL_STORAGE_SCALAR")
    return scalar


def storage_proofs(root, proofs, *, require_existing=True):
    require(type(proofs) is list and 1 <= len(proofs) <= 8, "STORAGE_PROOF_COUNT")
    slots, merged = {}, {}
    for p in proofs:
        fields(p, "key value proof", "STORAGE_PROOF_FIELDS")
        slot = int.from_bytes(raw(p["key"], 32))
        require(slot not in slots, "DUPLICATE_STORAGE_SLOT")
        items = p["proof"]
        if root == EMPTY_TRIE:
            require(not require_existing and items in ([], ["0x80"]), "EMPTY_TRIE_PROOF")
            value, nodes = b"", {}
        else:
            nodes = _proof_db(items)
            trie = HexaryTrie(nodes, root_hash=root)
            key = slot_key(slot)
            try:
                value = trie[key]
                path = [hx(rlp.encode(node)) for node in trie.get_proof(key)]
            except MissingTrieNode as exc:
                raise Rejected(f"MISSING_STORAGE_PROOF_NODE {hx(exc.missing_node_hash)}") from exc
            require(items == path, "STORAGE_PROOF_PATH")
        scalar = slot_value(value)
        require(not require_existing or scalar > 0, "NONEXISTING_PARENT_SLOT")
        require(scalar == quantity(p["value"]), "STORAGE_VALUE_MISMATCH")
        slots[slot] = scalar
        for node, data in nodes.items():
            _merge(merged, node, data)
    return slots, merged


def authenticate_state(root, witnesses, ctx, tx, *, child=False):
    addresses = participants(ctx, tx)
    sender, contract, beneficiary = addresses
    require(type(witnesses) is list and len(witnesses) == 3, "WITNESS_ACCOUNT_COUNT")
    projected = []
    contract_witness = None
    for row in witnesses:
        fields(row, "proof code", "WITNESS_FIELDS")
        rpc = row["proof"]
        fields(rpc, "address balance codeHash nonce storageHash accountProof storageProof", "ACCOUNT_PROOF_FIELDS")
        addr = raw(rpc["address"], 20)
        if addr == contract:
            contract_witness = row
        else:
            require(rpc["storageProof"] == [], "NONCONTRACT_STORAGE_PROOF")
        projected.append({"proof": {**rpc, "storageProof": []}, "code": row["code"]})
    accounts, db = authenticate(root, projected)
    require(set(accounts) == set(addresses) and contract_witness is not None, "WITNESS_PARTICIPANTS")
    require(all(accounts[a].code_hash == EMPTY_CODE and accounts[a].storage_root == EMPTY_TRIE
                for a in (sender, beneficiary)), "UNSUPPORTED_EOA_CODE_OR_STORAGE")
    require(all(a.balance or a.nonce or a.code_hash != EMPTY_CODE for a in accounts.values()),
            "UNSUPPORTED_EMPTY_ACCOUNT")
    account = accounts[contract]
    code = raw(contract_witness["code"], maximum=128)
    require(code and hx(account.code_hash) == ctx["contract_code_hash"], "PINNED_CONTRACT_CODE_HASH")
    values, storage_db = storage_proofs(account.storage_root, contract_witness["proof"]["storageProof"],
                                      require_existing=not child)
    require(sorted(f"0x{s:064x}" for s in values) == ctx["storage_slots"], "STORAGE_WITNESS_SET")
    return WitnessedState(accounts, db, code, values, storage_db)


def derive(tx, ctx, state):
    sender, contract, beneficiary = participants(ctx, tx)
    account = state.accounts[sender]
    require(tx.nonce == account.nonce < (1 << 64) - 1, "NONCE_MISMATCH_OR_OVERFLOW")
    require(INTRINSIC <= tx.gas_limit <= ctx["block_gas_limit"], "GAS_LIMIT")
    base = ctx["base_fee"]
    require(tx.gas_price >= base, "GAS_PRICE_BELOW_BASE_FEE")
    require(account.balance >= tx.gas_limit * tx.gas_price, "UPFRONT_FUNDS")
    execution = execute(state.code, state.slots, tx.gas_limit)
    fee = execution.gas_used * tx.gas_price
    burn = execution.gas_used * base
    tip = fee - burn
    miner = state.accounts[beneficiary]
    new = (replace(account, nonce=account.nonce + 1, balance=uint(account.balance - fee)),
           state.accounts[contract], replace(miner, balance=uint(miner.balance + tip)))
    require(all(a.balance or a.nonce or a.code_hash != EMPTY_CODE for a in new), "ACCOUNT_DELETION")
    require(sum(a.balance for a in new) + burn == sum(a.balance for a in state.accounts.values()),
            "BALANCE_CONSERVATION")
    return ContractDelta(execution, fee, burn, tip,
                         tuple(Change(addr, state.accounts[addr], a)
                               for addr, a in zip((sender, contract, beneficiary), new)))


def update_storage(root, db, changes):
    """Commitment-only primitive. The caller must supply an execution-authorized delta."""
    trie = HexaryTrie(dict(db), root_hash=root)
    before = graph(root, db)
    steps = []
    try:
        for slot, old, new in changes:
            key = slot_key(slot)
            original_root = hx(trie.root_hash)
            require(old > 0 and slot_value(trie[key]) == old, "STORAGE_PREIMAGE_MISMATCH")
            if new == 0:
                trie.delete(key)
            else:
                trie[key] = rlp.encode(uint(new))
            require(slot_value(trie[key]) == new, "STORAGE_POSTIMAGE_MISMATCH")
            steps.append({"slot": f"0x{slot:064x}", "secure_key": hx(key), "old": old, "new": new,
                          "action": "DELETE" if new == 0 else "REPLACE",
                          "pre_root": original_root, "post_root": hx(trie.root_hash)})
    except MissingTrieNode as exc:
        raise Rejected(f"MISSING_STORAGE_UPDATE_NODE {hx(exc.missing_node_hash)}") from exc
    after = graph(trie.root_hash, trie.db)
    require(before["opaque"] == after["opaque"], "OPAQUE_STORAGE_SUBTREE_CHANGED")
    return trie.root_hash, {"parent_storage_root": hx(root), "computed_storage_root": hx(trie.root_hash),
                            "mutations": steps, "before": before, "after": after}


def commit(tx, ctx, witnesses, proposed):
    """Reauthenticate and re-execute before accepting any account or storage proposal."""
    root = raw(ctx["parent_state_root"], 32)
    state = authenticate_state(root, witnesses, ctx, tx)
    genuine = derive(tx, ctx, state)
    require(proposed.execution == genuine.execution, "UNAUTHORIZED_STORAGE_DELTA")
    require(all(state.accounts.get(c.address) == c.old for c in proposed.accounts),
            "ACCOUNT_PREIMAGE_MISMATCH")
    require(proposed == genuine, "UNAUTHORIZED_ACCOUNT_DELTA")
    contract_preimage = state.accounts[tx.recipient]
    post_storage, storage_record = update_storage(contract_preimage.storage_root, state.storage_db,
                                                   genuine.execution.committed)
    before = graph(root, state.accounts_db)
    trie = HexaryTrie(dict(state.accounts_db), root_hash=root)
    rows = []
    try:
        for c in genuine.accounts:
            new = replace(c.new, storage_root=post_storage) if c.address == tx.recipient else c.new
            k = keccak(c.address)
            parent_rlp, new_rlp = c.old.rlp_bytes(), new.rlp_bytes()
            require(trie[k] == parent_rlp, "ACCOUNT_TRIE_PREIMAGE_MISMATCH")
            intermediate = hx(trie.root_hash)
            trie[k] = new_rlp
            require(trie[k] == new_rlp, "ACCOUNT_TRIE_POSTIMAGE_MISMATCH")
            rows.append({"address": hx(c.address), "secure_key": hx(k), "old_rlp": hx(parent_rlp),
                         "new_rlp": hx(new_rlp), "old_nonce": c.old.nonce, "new_nonce": new.nonce,
                         "old_balance": c.old.balance, "new_balance": new.balance,
                         "old_storage_root": hx(c.old.storage_root), "new_storage_root": hx(new.storage_root),
                         "code_hash": hx(new.code_hash), "pre_root": intermediate, "post_root": hx(trie.root_hash)})
    except MissingTrieNode as exc:
        raise Rejected(f"MISSING_ACCOUNT_UPDATE_NODE {hx(exc.missing_node_hash)}") from exc
    after = graph(trie.root_hash, trie.db)
    require(before["opaque"] == after["opaque"], "OPAQUE_ACCOUNT_SUBTREE_CHANGED")
    return {"parent_state_root": hx(root), "storage": storage_record, "accounts": rows,
            "account_trie_before": before, "account_trie_after": after,
            "transaction_post_state_root": hx(trie.root_hash)}
