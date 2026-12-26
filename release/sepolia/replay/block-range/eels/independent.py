"""Independent, bounded EELS replay of retained local Cancun trial data.

Only mined public transactions and trie nodes are read. No HTTP or wallet code.
"""
from collections import defaultdict
from hashlib import sha256
import json
import re
import os
import stat
import sys

from ethereum.crypto.hash import keccak256 as keccak
from ethereum.forks.cancun import fork, vm
from ethereum.forks.cancun.blocks import Block, decode_receipt
from ethereum.forks.cancun.bloom import logs_bloom
from ethereum.forks.cancun.state_tracker import BlockState, extract_block_diff
from ethereum.forks.cancun.transactions import (
    BlobTransaction, chain_id, decode_transaction, recover_sender,
)
from ethereum.forks.cancun.utils.address import compute_contract_address
from ethereum.forks.cancun.vm.instructions import Ops
from ethereum.merkle_patricia_trie import Trie, root, trie_get, trie_set
from ethereum.state import Account, EMPTY_CODE_HASH
from ethereum.state_mpt import State, apply_changes_to_state, set_account
from ethereum.trace import OpStart, set_evm_trace
from ethereum_rlp import rlp
from ethereum_types.bytes import Bytes32
from ethereum_types.numeric import Uint, U64, U256

GENESIS = bytes.fromhex("881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92")
LOCK = "5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38"
CHAIN = 11155111
ROLES = ("TestCaw", "CawUsernameRegistration", "FundedNames", "FundedWallet")
SIZES = (3074, 6587, 10032, 17547)
ZERO = bytes(20)


def need(test, reason):
    if not test:
        raise ValueError(reason)


def as_hex(x):
    return "0x" + x.hex()


def number(b):
    return int.from_bytes(b, "big")


def word(i):
    return Bytes32(i.to_bytes(32, "big"))


def digest(b):
    return sha256(b).hexdigest()


def read_file(path, limit):
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW), "rb") as f:
        before = os.fstat(f.fileno())
        need(stat.S_ISREG(before.st_mode) and 0 < before.st_size <= limit, "input type or size")
        raw = f.read(limit + 1)
        after = os.fstat(f.fileno())
    need(len(raw) == before.st_size == after.st_size and before.st_mtime_ns == after.st_mtime_ns,
         "input size or time changed")
    return raw


def records(raw, limit, maxlen):
    pos = count = 0
    while pos < len(raw):
        tag = raw[pos]
        need(tag >= 192, "RLP list")
        if tag <= 247:
            n = tag - 191
        else:
            size = tag - 247
            n = 1 + size + number(raw[pos + 1:pos + 1 + size])
        need(0 < n <= maxlen and pos + n <= len(raw) and count < limit, "RLP bounds")
        part = raw[pos:pos + n]
        yield part
        count += 1
        pos += n


def decode_chain(raw, height, tip):
    need(5 <= height <= 4096 and re.fullmatch("0x[0-9a-f]{64}", tip), "outside tip")
    parent = GENESIS
    gas = 0
    blocks = []
    for n, encoded in enumerate(records(raw, height, 1 << 20), 1):
        block = rlp.decode_to(Block, encoded)
        need(rlp.encode(block) == encoded, "RLP round trip")
        h = block.header
        need(h.parent_hash == parent and h.number == n and h.timestamp == 1900000000 + n,
             "genesis, parent or schedule")
        need(not block.ommers and not block.withdrawals and not h.difficulty and not h.blob_gas_used
             and h.ommers_hash == keccak(rlp.encode(())), "trial block")
        need(int(h.gas_used) <= int(h.gas_limit) <= 10**9 and len(block.transactions) <= 128, "block budget")
        need(n > 4 or len(block.transactions) == 1, "deployment schedule")
        gas += int(h.gas_used)
        need(gas <= 500_000_000, "range budget")
        parent = keccak(rlp.encode(h))
        blocks.append((block, parent))
    need(len(blocks) == height and as_hex(parent) == tip, "external end hash")
    return blocks


def creation(i, tx, sender, contracts, meta):
    length = SIZES[i]
    need(not tx.to and tx.nonce == i and digest(tx.data[:length]) == meta["creationSha256"],
         "creation")
    tail = tx.data[length:]
    if i == 0:
        need(not tail, "no constructor arguments")
    else:
        prev = word(number(contracts[-1]))
        if i < 3:
            need(tail == prev, "dependency order")
        else:
            need(len(tail) == 2080 and tail[:32] == word(96) and tail[64:96] == prev
                 and tail[96:128] == word(1952), "wallet dependency")
    return compute_contract_address(sender, tx.nonce)


def empty_state(blocks, lock):
    state = State()
    contracts = []
    creators = set()
    senders = set()
    for i, (block, _) in enumerate(blocks):
        for item in block.transactions:
            tx = decode_transaction(item)
            need(not isinstance(tx, BlobTransaction) and chain_id(tx) == CHAIN and not tx.value,
                 "transaction profile")
            need(int(tx.gas) <= 100_000_000, "transaction budget")
            sender = recover_sender(tx)
            senders.add(sender)
            if i < 4:
                creators.add(sender)
                contracts.append(creation(i, tx, sender, contracts, lock[ROLES[i]]))
            else:
                need(tx.to in contracts, "unsupported destination")
    need(len(creators) == 1 and len(set(contracts)) == 4 and not senders.intersection(contracts),
         "trial addresses")
    # Gas headroom for transaction senders only. Never claim the full genesis allocation.
    for address in senders:
        set_account(state, address, Account(Uint(0), U256(1 << 120), EMPTY_CODE_HASH))
    return state, contracts


class Reads:
    """Record storage accesses even when the local trie retains a zero."""
    def __init__(self):
        self.touched = defaultdict(set)

    def __call__(self, evm, event):
        if type(event) is OpStart and event.op in (Ops.SLOAD, Ops.SSTORE) and evm.stack:
            group = self.touched[evm.message.current_target]
            group.add(word(int(evm.stack[-1])))
            need(len(group) <= 65536, "trial storage bound")

    def hashes(self, s, addr):
        canonical = Trie(secured=True, default=U256(0))
        trial = Trie(secured=True, default=None)
        for k in self.touched[addr]:
            value = s.get_storage(addr, k)
            trie_set(canonical, k, value)
            trie_set(trial, k, rlp.encode(value))
        normal = root(canonical)
        if addr in s._storage_tries:
            need(normal == root(s._storage_tries[addr]), "storage trace")
        return as_hex(normal), as_hex(root(trial))


def execute(block, state, past):
    h = block.header
    changes = BlockState(pre_state=state)
    env = vm.BlockEnvironment(
        chain_id=U64(CHAIN), state=changes, block_gas_limit=h.gas_limit,
        block_hashes=past[-256:], coinbase=h.coinbase, number=h.number,
        base_fee_per_gas=h.base_fee_per_gas, time=h.timestamp, prev_randao=h.prev_randao,
        excess_blob_gas=h.excess_blob_gas, parent_beacon_block_root=h.parent_beacon_block_root,
    )
    result = fork.apply_body(env, block.transactions, block.withdrawals)
    need(result.block_gas_used == h.gas_used and result.blob_gas_used == h.blob_gas_used,
         "execution gas")
    need(root(result.transactions_trie) == h.transactions_root, "transaction trie")
    need(root(result.receipts_trie) == h.receipt_root, "receipt trie")
    need(root(result.withdrawals_trie) == h.withdrawals_root, "withdrawal trie")
    need(logs_bloom(result.block_logs) == h.bloom, "logs")
    apply_changes_to_state(state, extract_block_diff(changes))
    return result


def nibble_path(b):
    return [item for pair in ((v >> 4, v & 15) for v in b) for item in pair]


class AccountNodes:
    """Only hashed children can occur on these fixed-size account paths."""

    def __init__(self, raw):
        self.store = {}
        self.seen = set()
        for part in records(raw, 4 * 65, 8192):
            key = keccak(part)
            need(key not in self.store, "duplicate account node")
            node = rlp.decode(part)
            need(isinstance(node, (tuple, list)) and rlp.encode(node) == part, "account node")
            self.store[key] = node

    def open(self, anchor, address):
        key = anchor
        remaining = nibble_path(keccak(address))
        for _ in range(65):
            need(isinstance(key, bytes) and len(key) == 32 and key in self.store, "account path")
            self.seen.add(key)
            node = self.store[key]
            if len(node) == 17:
                need(remaining and node[16] == b"", "account branch")
                key = node[remaining.pop(0)]
                continue
            need(len(node) == 2 and isinstance(node[0], bytes) and node[0], "compact path")
            compact = nibble_path(node[0])
            flag = compact[0]
            need(flag < 4 and (flag & 1 or compact[1] == 0), "account prefix")
            suffix = compact[1 if flag & 1 else 2:]
            need(remaining[:len(suffix)] == suffix, "account suffix")
            del remaining[:len(suffix)]
            if flag & 2:
                need(not remaining and isinstance(node[1], bytes), "account end")
                return node[1]
            need(bool(suffix), "empty extension")
            key = node[1]
        raise ValueError("path length")

    def confirm(self, head, state, addresses, lock, trial_roots):
        for role, addr in zip(ROLES, addresses, strict=True):
            a = state.get_account_optional(addr)
            need(a is not None, "missing contract")
            raw = bytes.fromhex(trial_roots[role][2:])
            expected = rlp.encode((a.nonce, a.balance, raw, a.code_hash))
            need(self.open(head.state_root, addr) == expected, "account commitment")
            code = bytearray(state.get_code(a.code_hash))
            need(keccak(bytes(code)) == a.code_hash, "runtime hash")
            for ref in lock[role]["immutableReferences"]:
                start = ref["start"]
                need(ref["length"] == 32 and start + 32 <= len(code), "immutable")
                code[start:start + 32] = bytes(32)
            need(digest(code) == lock[role]["templateSha256"], "runtime template")
        need(len(self.seen) == len(self.store), "unexpected account nodes")


def mapping(key, slot):
    return keccak(key + word(slot))


def bonus(get, token, stake):
    if not stake:
        return 0
    depth, index = get(word(10)), get(mapping(token, 8))
    need(depth <= 64 and index < (1 << depth), "tree dimensions")
    mask = (1 << 128) - 1

    def packed(level, pos):
        return keccak(word(pos) + mapping(word(level), 9))

    amount = 0
    for level in range(depth, 0, -1):
        key = packed(level, index >> level)
        total = get(key)
        weight = total & mask
        rem = get(word(number(key) + 1)) & mask
        child = index >> (level - 1)
        left = get(packed(level - 1, child & ~1)) & mask
        need(0 <= left <= weight and 0 <= rem < weight, "reward weights")
        amount += total >> 128
        share = (amount * left + rem) // weight
        amount = amount - share if child & 1 else share
    leaf = get(packed(0, index))
    need(leaf & mask == stake, "stake leaf")
    return amount + (leaf >> 128)


class Journal:
    def __init__(self, contracts):
        self.contracts = contracts
        self.names = {}
        self.owners = {}
        self.epochs = defaultdict(int)
        self.posts = defaultdict(list)
        self.transitions = []
        self.sequence = self.tx_count = self.failures = self.gas = 0

    def register(self, tx, token):
        data = tx.data
        need(tx.to == self.contracts[1] and data[:4] == keccak(b"register(string)")[:4]
             and number(data[4:36]) == 32, "registration call")
        size = number(data[36:68])
        name = data[68:68 + size]
        need(token not in self.names and re.fullmatch(rb"[a-z0-9]{1,64}", name)
             and size == len(name) and keccak(name) == token, "registration name")
        self.names[token] = name.decode("ascii")

    def add_post(self, height, event):
        _, post, token, origin = event.topics
        data = event.data
        length = number(data[64:96])
        current = self.epochs[token]
        author = self.owners[token]
        need(word(number(author)) == origin and number(data[:32]) == current
             and number(data[32:64]) == 64 and len(data) == 96 + 32 * ((length + 31) // 32),
             "post owner, epoch or offset")
        body = data[96:96 + length]
        self.sequence += 1
        commitment = keccak(word(CHAIN) + word(number(event.address)) + word(self.sequence)
                            + token + word(current) + keccak(body))
        need(commitment == post, "publication commitment")
        self.posts[token].append(dict(ID=as_hex(post), Block=height, Sequence=self.sequence,
                                      Writer=as_hex(author), Epoch=str(current), Body=body.decode("utf8")))

    def observe(self, block, result):
        height = int(block.header.number)
        self.gas += int(result.block_gas_used)
        for i, encoded in enumerate(block.transactions):
            tx = decode_transaction(encoded)
            rec = decode_receipt(trie_get(result.receipts_trie, rlp.encode(Uint(i))))
            self.tx_count += 1
            if not rec.succeeded:
                self.failures += 1
                need(height > 4 and not rec.logs, "failed creation or emitted logs")
                continue
            for event in rec.logs:
                if len(event.topics) != 4:
                    continue
                if event.address == self.contracts[1] and event.topics[0] == keccak(b"Transfer(address,address,uint256)"):
                    _, old, new, token = event.topics
                    owner = self.owners.get(token, ZERO)
                    need(word(number(owner)) == old and 0 < number(new) < (1 << 160), "transfer chain")
                    if owner == ZERO:
                        self.register(tx, token)
                    if old != new:
                        self.owners[token] = new[-20:]
                        self.epochs[token] += 1
                        self.transitions.append({"Block":height, "ID":as_hex(token), "From":as_hex(owner),
                                                 "To":as_hex(new[-20:])})
                if event.address == self.contracts[2] and event.topics[0] == keccak(b"Publish(bytes32,uint256,address,uint256,string)"):
                    self.add_post(height, event)

    def snapshot(self, height, head, state, trace, *, before_registration=False, include_roots=True):
        def at(addr):
            return lambda key: int(state.get_storage(addr, key))
        token, registry, pool, wallet = (at(x) for x in self.contracts)
        rows = {}
        credit = staked = active = 0
        need((self.names or (before_registration and height in (5, 6))) and
             self.owners.keys() == self.names.keys(), "all usernames")
        for key, name in self.names.items():
            owner = self.owners[key]
            epoch = self.epochs[key]
            need(registry(mapping(key, 2)) == number(owner) and registry(mapping(key, 8)) == epoch,
                 "owner or epoch")
            stake = pool(mapping(key, 2))
            pending = bonus(pool, key, stake)
            balance = pool(mapping(key, 1)) + pending
            credit += balance
            staked += stake
            active += int(bool(stake))
            posts = list(self.posts.get(key, ()))
            for post in posts:
                start = number(mapping(bytes.fromhex(post["ID"][2:]), 12))
                need([pool(word(start + j)) for j in range(3)] ==
                     [number(key), int(post["Writer"], 16), int(post["Epoch"])], "publication storage")
            rows[name] = dict(tokenId=as_hex(key), owner=as_hex(owner), Epoch=str(epoch),
                              Credit=str(balance), Stake=str(stake), Direct=str(pool(mapping(key, 3))),
                              Rewards=str(pool(mapping(key, 4)) + pending), Pending=str(pending), posts=posts or None)
        need((credit, staked, active, self.sequence) == tuple(pool(word(i)) for i in (5, 6, 7, 11)),
             "aggregate accounting")
        custody = token(mapping(word(number(self.contracts[2])), 0))
        need(custody >= credit + staked, "pool coverage")
        normal, local = {}, {}
        # The custody reader checks contract roots against four paths at
        # the terminal height only. Earlier rows carry no state proof.
        if include_roots:
            for role, address in zip(ROLES, self.contracts, strict=True):
                normal[role], local[role] = trace.hashes(state, address)
        return dict(height=height, head=as_hex(head), transactions=self.tx_count, reverted=self.failures,
                    gas=self.gas, names=rows, ownership=list(self.transitions), walletNonce=str(wallet(word(0))),
                    walletTokens=str(token(mapping(word(number(self.contracts[3])), 0))),
                    totalCredit=str(credit), totalStaked=str(staked), escrow=str(custody),
                    canonicalRoots=normal, contractRoots=local)


def replay(raw, tip_nodes, lock_raw, height, tip, earlier, query=None, *, observe=None, project_block=None,
           custody_profile=None):
    need(not sys.flags.optimize and digest(lock_raw) == LOCK, "build lock")
    lock = json.loads(lock_raw)
    need(earlier == sorted(set(earlier)) and len(earlier) <= 16 and
         all(4 < n < height for n in earlier), "earlier heights")
    # Only this isolated 170-block acquisition checks all 166 post-creation
    # snapshots. Existing callers keep their original cap and storage policy.
    if custody_profile is not None:
        need(custody_profile in ("canonical", "retained-zero") and height == 170
             and earlier == [] and query is None and project_block is None, "custody profile")
    need(query is None or re.fullmatch("[a-z0-9]{1,64}", query), "requested name")
    blocks = decode_chain(raw, height, tip)
    state, addresses = empty_state(blocks, lock)
    proof = AccountNodes(tip_nodes)
    head = blocks[-1][0].header
    for address in addresses:
        proof.open(head.state_root, address)
    need(len(proof.seen) == len(proof.store), "unexpected nodes")
    book = Journal(addresses)
    past = [GENESIS]
    views = []
    tracker = Reads()
    prev_trace = set_evm_trace(tracker)
    try:
        for n, (block, identifier) in enumerate(blocks, 1):
            execution = execute(block, state, past)
            book.observe(block, execution)
            if project_block is not None:
                # Trusted in-memory projection only. A caller must withhold
                # its results until the final account checks below succeed.
                project_block(block, identifier, execution)
            past.append(identifier)
            if custody_profile is not None:
                need(book.tx_count <= 29 and len(book.names) <= 2 and book.sequence <= 3 and
                     len(book.transitions) <= 3, "outside two-name trial")
            if n in earlier or n == height or (custody_profile is not None and n >= 5):
                view = book.snapshot(n, identifier, state, tracker,
                                     before_registration=custody_profile is not None,
                                     include_roots=custody_profile is None or n == height)
                need(query is None or query in view["names"], "name not present at selected height")
                views.append(view)
                if observe is not None:
                    observe(n, block.header, view, state, addresses, tracker)
        roots = "canonicalRoots" if custody_profile == "canonical" else "contractRoots"
        proof.confirm(head, state, addresses, lock, views[-1][roots])
    finally:
        set_evm_trace(prev_trace)
    return dict(scope="LOCAL_EELS_CANCUN_REPLAY", terminalAccountsProved=4,
                earlierAccountsProved=0, worldStateProved=False, signingEnabled=False,
                sourceCustodyProved=False, signingAuthorityRecovered=False, publicFinality=False,
                requestedName=query, blocksSha256=digest(raw), nodesSha256=digest(tip_nodes), views=views)


def main(argv):
    need(6 <= len(argv) <= 7, "arguments")
    block_path, nodes_path, lock, height, pin, at, *query = argv
    slots = [] if at == "-" else [int(item) for item in at.split(",")]
    return replay(read_file(block_path, 16 << 20), read_file(nodes_path, 2 << 20),
                  read_file(lock, 1 << 20), int(height), pin, slots, query[0] if query else None)


if __name__ == "__main__":
    try:
        result = main(sys.argv[1:])
    except Exception:
        sys.exit("INCOMPLETE. Check the trial profile, externally chosen end, program lock, blocks and nodes.")
    print(json.dumps(result, sort_keys=True, separators=(",", ":")))
