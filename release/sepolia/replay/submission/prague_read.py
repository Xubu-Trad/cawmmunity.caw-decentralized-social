"""Independent Prague execution of the fixed #6 and #7 synthetic transcripts.

Read data only. No networking, signer, arbitrary program input or use of
balance, transfer or gas outcomes reported by the other execution engine.
"""
from hashlib import sha256
from io import BytesIO
from types import SimpleNamespace
import json
from pathlib import Path
import stat
import sys
from zipfile import ZipFile

from ethereum.crypto.hash import keccak256
from ethereum.forks.prague import fork, vm
from ethereum.forks.prague.blocks import decode_receipt
from ethereum.forks.prague.state_tracker import BlockState, TransactionState, extract_block_diff
from ethereum.forks.prague.transactions import (chain_id, decode_transaction,
                                              encode_transaction, recover_sender)
from ethereum.forks.prague.utils.address import compute_contract_address
from ethereum.merkle_patricia_trie import copy_trie, trie_get
from ethereum.forks.prague.utils.message import prepare_message
from ethereum.forks.prague.vm.eoa_delegation import recover_authority
from ethereum.forks.prague.vm.interpreter import Revert, process_message_call
from ethereum.state import Account, Address, EMPTY_CODE_HASH
from ethereum.state_mpt import State, apply_changes_to_state, set_account, store_code
from ethereum_types.bytes import Bytes32
from ethereum_types.numeric import Uint, U64, U256

FIXTURES = {
    6: ("cca343fbef9277600215f910663b9bf367d5ed47303820a8c7039874187af7b4", "issue6-e01/"),
    7: ("216c5ffde44fc6bd07d6c7a61b949ba0999322d51b6a7a205257264f8fd5c939",
        "CAWmmunity_Issue7_E01_Evidence/"),
}
TOKEN = bytes.fromhex("f3b9569f82b18aef890de263b84189bd33ebe452")
MINER = bytes.fromhex("00"*18 + "feee")
ZERO = Bytes32(bytes(32))
GATE = "PREREQUISITE-signed-type4"


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def raw(x):
    need(isinstance(x, str) and x.startswith("0x"), "hex data")
    return bytes.fromhex(x[2:])


def num(x):
    return int(x, 16) if isinstance(x, str) else int(x)


def load(issue, path):
    pin, prefix = FIXTURES[issue]
    meta = path.lstat()
    need(stat.S_ISREG(meta.st_mode) and 0 < meta.st_size <= 32 << 20, "size")
    with path.open("rb") as stream:
        data = stream.read((32 << 20) + 1)
    need(sha256(data).hexdigest() == pin, "archive pin")
    with ZipFile(BytesIO(data)) as package:
        need(len(package.namelist()) == len(set(package.namelist())), "repeated member")
        def get(name):
            obj = package.getinfo(prefix + name + ".json")
            need(obj.file_size < 8 << 20, "oversize member")
            return json.loads(package.read(obj))
        config = get("DEPLOYMENTS")
        if issue == 6:
            return config["code"], get("TRANSACTIONS"), get("RPC_LOG"), []
        return config, get("EXECUTION_LOGS/setup-transactions"), get("EXECUTION_LOGS/parent-rpc"), get("OBSERVATIONS")


def account(state, address):
    return state.get_account_optional(address) or Account(Uint(0), U256(0), EMPTY_CODE_HASH)


def fund(state, address, value):
    prior = account(state, address)
    new = Account(prior.nonce, U256(value), prior.code_hash)
    set_account(state, address, None if new == Account(Uint(0), U256(0), EMPTY_CODE_HASH) else new)


def decode(row):
    obj = row.get("worker", row)
    payload = raw(obj["raw"])
    need(0 < len(payload) <= 65536 and payload[0] in (2,4), "envelope")
    tx = decode_transaction(payload)
    sender = recover_sender(tx)
    need(encode_transaction(tx) == payload and chain_id(tx) == 31337 and not tx.value
         and 0 < int(tx.gas) <= 10000000, "fixed local scope")
    need(sender == raw(row["submitter" if "worker" in row else "signer"])
         and sender != MINER, "source")
    digest = keccak256(payload)
    need(digest == raw(obj["rawHash" if "worker" in row else "hash"]), "envelope hash")
    if "worker" in row:
        need(raw(row["calldata"]) == tx.data and sender == raw(obj["submitter"]), "worker")
    return tx, sender, digest, payload[0]


def verify_receipt(got, saved, spent, kind, payload_hash, contract, first_gate):
    need(num(saved["type"]) == kind and got.succeeded == bool(num(saved["status"])) and
         raw(saved["transactionHash"]) == payload_hash and
         got.bloom == raw(saved["logsBloom"]) and len(got.logs) == len(saved["logs"]), "receipt")
    need((raw(saved["contractAddress"]) if saved["contractAddress"] else None) == contract, "contract")
    for x, y in zip(got.logs, saved["logs"]):
        need(raw(y["address"]) == x.address and tuple(map(raw, y["topics"])) == x.topics
             and raw(y["data"]) == x.data and not y["removed"]
             and raw(y["transactionHash"]) == payload_hash, "logs")
    pair = (int(spent), int(got.cumulative_gas_used))
    observed = (num(saved["gasUsed"]), num(saved["cumulativeGasUsed"]))
    if first_gate:
        need(pair == (46000, 46000) and observed == (36800, 36800), "changed first disagreement")
        return False
    need(pair == observed, "gas")
    return True


class Chain:
    def __init__(self):
        self.state = State()
        self.height = 0
        self.at = 1800000000
        self.ref = None
        self.base = 0
        self.output = None

    def branch(self):
        # At a block boundary only. Accounts and words are immutable.
        # Copy every mutable trie and code map. Never copy the running block.
        other = Chain()
        other.height, other.at = self.height, self.at
        data = self.state
        other.state = State(copy_trie(data._main_trie),
                            {k: copy_trie(t) for k,t in data._storage_tries.items()},
                            dict(data._code_store))
        return other

    def env(self, base):
        return vm.BlockEnvironment(chain_id=U64(31337), state=BlockState(pre_state=self.state),
                                   block_gas_limit=Uint(30000000), block_hashes=[], coinbase=MINER,
                                   number=Uint(self.height), base_fee_per_gas=Uint(base), time=U256(self.at),
                                   prev_randao=ZERO, excess_blob_gas=U64(0), parent_beacon_block_root=ZERO)

    def invoke(self, address, data, caller=bytes(20), gas=500000):
        # Queries execute only against this state. Never apply the call's diff.
        need(0 < gas <= 30000000, "call limit")
        env = self.env(0)
        tx_env = vm.TransactionEnvironment(
            origin=Address(caller), gas_price=Uint(0), gas=Uint(gas),
            access_list_addresses={Address(MINER)}, access_list_storage_keys=set(),
            state=TransactionState(parent=env.state), blob_versioned_hashes=(),
            authorizations=(), index_in_block=None, tx_hash=None)
        call = SimpleNamespace(to=Address(address), data=data, value=U256(0))
        result = process_message_call(prepare_message(env, tx_env, call))
        need(result.error is None or isinstance(result.error, Revert), "unexpected query failure")
        return result.return_data, result.error is not None

    def snapshot(self, probe):
        def read(address, signature, id_=None, length=32):
            args = b"" if id_ is None else id_.to_bytes(32, "big")
            data, failed = self.invoke(address, keccak256(signature.encode())[:4] + args)
            need(not failed and len(data) == length, "getter")
            return data

        registry = read(probe, "registry()")[-20:]
        grants = [read(registry, "authority(uint256)", key, 64) for key in (1, 2, 3)]

        def vector(signature):
            return [str(int.from_bytes(read(probe, signature + "(uint256)", key), "big"))
                    for key in (1, 2, 3)]

        def scalar(signature):
            return str(int.from_bytes(read(probe, signature + "()"), "big"))

        book = dict(Credits=vector("credits"), Stakes=vector("stakes"), Nonces=vector("nonces"),
                    Owners=["0x" + x[12:32].hex() for x in grants],
                    Epochs=[str(int.from_bytes(x[32:], "big")) for x in grants],
                    Dust=scalar("poolDust"), Messages=scalar("messageCount"), Total=scalar("totalCredits"))
        need(all(x[:12] == bytes(12) for x in grants), "owner encoding")
        return book

    def payers(self, addresses):
        result = []
        for sender in addresses:
            record = account(self.state, sender)
            result.append(dict(Address="0x"+sender.hex(), Nonce=str(record.nonce), Wei=str(record.balance)))
        return result

    def run(self, row, *, compare=True, empty_gate=False, index=None, probe=None, senders=None):
        tx, sender, digest, kind = decode(row)
        original = row["receipt"]
        height, at = num(original["blockNumber"]), num(original["blockTimestamp"])
        original_index = num(original["transactionIndex"])
        idx = original_index if index is None else index
        price = num(original["effectiveGasPrice"])
        base = price - int(tx.max_priority_fee_per_gas)
        need(0 <= base <= price < int(tx.max_fee_per_gas) and 0 < height <= 64
             and self.at <= at <= 1800000500 and raw(original["from"]) == sender, "context")
        if not idx:
            need(height > self.height, "order")
            self.height, self.at, self.base, self.ref = height, at, base, original["blockHash"]
            self.output = vm.BlockOutput()
        out = self.output
        need((self.height, self.at, self.base, self.ref) == (height, at, base, original["blockHash"])
             and len(out.receipt_keys) == idx, "position")
        env = self.env(base)
        delta = env.state
        before = account(self.state, sender)
        if kind == 4:
            need(len(tx.authorizations) == 1, "one authorization")
            entry = tx.authorizations[0]
            self.authority = recover_authority(entry)
            need(self.authority != sender and entry.chain_id == 31337 and
                 entry.nonce == account(self.state, self.authority).nonce and
                 account(self.state, entry.address).code_hash != EMPTY_CODE_HASH, "delegation prestate")
        tracked = tx.to == probe or "worker" in row
        prior = self.snapshot(tx.to) if tracked else None
        payers = self.payers(senders) if senders else None
        old_gas = int(out.block_gas_used)
        fork.process_transaction(env, out, tx, Uint(idx))
        got = decode_receipt(trie_get(out.receipts_trie, out.receipt_keys[-1]))
        changes = extract_block_diff(delta)
        apply_changes_to_state(self.state, changes)
        if kind == 4:
            delegated = account(self.state, self.authority)
            need(delegated.nonce == int(entry.nonce) + 1 and
                 self.state.get_code(delegated.code_hash) == b"\xef\x01\x00" + entry.address,
                 "applied delegation")
        spent = int(out.block_gas_used) - old_gas
        after = account(self.state, sender)
        need(int(before.nonce) == int(tx.nonce) and int(after.nonce) == int(tx.nonce) + 1
             and int(before.balance) - int(after.balance) == spent * price, "debit or nonce")
        contract = None if tx.to else compute_contract_address(sender, Uint(tx.nonce))
        check = None
        if compare:
            need(idx == original_index, "receipt index")
            check = verify_receipt(got, original, spent, kind, digest, contract, empty_gate)
        terms = None
        if tracked:
            terms = analyze(tx, got, at, prior, self.snapshot(tx.to))
            terms.update(AttemptHash="0x"+digest.hex(), CalldataHash="0x"+keccak256(tx.data).hex(),
                         GasUsed=spent, NativeWei=str(spent * price), Block=height, Position=idx,
                         NativePayer="0x"+sender.hex(), MaxNativeWei=str(int(tx.max_fee_per_gas)*int(tx.gas)),
                         InclusionTime=at)
            if senders:
                terms["Native"] = dict(Before=payers, After=self.payers(senders),
                                       PriceWei=str(price), EnvelopeNonce=str(int(tx.nonce)))
        return dict(action=terms, exact=check, success=bool(got.succeeded), logs=len(got.logs), gas=spent,
                    nativeWei=str(spent*price), type=kind,
                    payerNonce=[int(before.nonce),int(after.nonce)])


def analyze(tx, receipt, at, before, after):
    # E-01 post, one payer ID and three weights. The cost, recipients,
    # content and resulting counter are checked against two independent
    # views of the same execution (logs and storage), even for reverted calls.
    args = tx.data[4:]
    need(tx.data[:4].hex() == "62f509b3" and len(args) >= 320, "post")

    def n(buf, start):
        need(0 <= start and start + 32 <= len(buf), "short field")
        return int.from_bytes(buf[start:start+32], "big")

    def words(buf, start):
        length = n(buf, start)
        need(0 < length <= 1680 and start+32+length <= len(buf), "content")
        return buf[start+32:start+32+length]

    need(n(args, 0) == 64 and n(args, 64) == 1 and n(args, 256) == 224, "call fields")
    text = words(args, 288)
    need(0 < len(text.decode("utf-8")) <= 420, "text")
    terms = dict(Action="post from ID 1", OwnerEpoch=str(n(args, 96)), ActionNonce=str(n(args, 128)),
                 ValidAfter=n(args, 160), Deadline=n(args, 192), Text=text.decode("utf-8"),
                 PoolCommitment="0x" + args[224:256].hex())
    result = dict(Before=before, After=after, Terms=terms)
    if not receipt.succeeded:
        need(not receipt.logs and before == after, "charge despite failure")
        return dict(result, Outcome="REVERTED", TestCharge="0", ToID2="0", ToID3="0", Dust="0")
    need(len(receipt.logs) == 1 and n(args, 160) <= at < n(args, 192), "settlement timing")
    event = receipt.logs[0]
    signature = b"Posted(uint256,uint256,address,uint256,uint256,bytes,uint256,bytes32,uint256,uint256,uint256,uint256)"
    need(event.address == tx.to and len(event.topics) == 4 and event.topics[0] == keccak256(signature)
         and n(event.topics[2], 0) == 1 and n(event.topics[1], 0) == int(after["Messages"])
         and n(event.topics[3], 0) == num(before["Owners"][0]), "event")
    data = event.data
    need(n(data, 0) == n(args, 96) == int(before["Epochs"][0])
         and n(data, 32) == n(args, 128) == int(before["Nonces"][0]) and n(data, 64) == 288 and
         words(data, 288) == text and n(data, 128) == n(args, 224) and n(data, 160) == 0, "post terms")
    debit, left, right, dust = (n(data, offset) for offset in (96, 192, 224, 256))
    stake2, stake3 = map(int, before["Stakes"][1:])
    total = stake2 + stake3
    need(debit == 5000 * 10**18 and total > 0 and left == debit * stake2 // total
         and right == debit * stake3 // total and left + right + dust == debit, "charge or distribution")
    need(all(before[key] == after[key] for key in ("Owners", "Epochs", "Stakes")), "mutated identity")
    need([int(y)-int(x) for x, y in zip(before["Credits"], after["Credits"])] == [-debit, left, right]
         and [int(y)-int(x) for x, y in zip(before["Nonces"], after["Nonces"])] == [1, 0, 0]
         and int(after["Messages"]) == int(before["Messages"]) + 1
         and int(after["Dust"]) == int(before["Dust"]) + dust
         and int(after["Total"]) == int(before["Total"]) - dust, "application deltas")
    return dict(result, Outcome="SETTLED", TestCharge=str(debit), ToID2=str(left), ToID3=str(right), Dust=str(dust))


def orders(chain, rows):
    left, right = map(decode, rows)
    need(left[0].data == right[0].data and left[0].to == right[0].to and
         left[1] != right[1] and left[2] != right[2], "counterfactual pair")
    simulations = []
    for i in (0, 1):
        branch = chain.branch()
        senders = (left[1], right[1])
        first = branch.run(rows[i], compare=False, senders=senders, index=0)
        second = branch.run(rows[1-i], compare=False, senders=senders, index=1)
        need(first["success"] and not second["success"] and first["logs"] == 1
             and second["logs"] == 0, "one settlement")
        simulations.append(dict(winner="relay" if not i else "alternate", applied=[first, second]))
    return simulations


def run(issue, path, *, visit=None):
    need(visit is None or issue == 6 and callable(visit), "wallet observation only")
    codes, saved, trace, submissions = load(issue, path)
    chain = Chain()
    txs = []
    index = cursor = snapshots = jump = 0
    stats = dict(Calls=0, ReadReverts=0, CodeQueries=0, NonceQueries=0, NativeBalanceQueries=0)
    restore = paired = pair = difference = None
    for item in trace:
        request = item["request"]
        args, method = request.get("params", []), request["method"]
        value = item.get("response", {}).get("result")
        if method == "anvil_setBalance":
            amount = num(args[1])
            need(amount in (0,10**21), "funds")
            fund(chain.state, raw(args[0]), amount)
        elif method == "anvil_setCode":
            need(raw(args[0]) == TOKEN and raw(args[1]) ==
                 raw(codes["token"]["runtime" if issue == 6 else "code"]), "token override")
            original = account(chain.state, TOKEN)
            set_account(chain.state, TOKEN, Account(original.nonce, original.balance,
                                                   store_code(chain.state, raw(args[1]))))
        elif method == "evm_snapshot":
            need(restore is None and paired is None, "snapshot")
            for name, program in codes.items():
                if name == "initialState":
                    continue
                code = chain.state.get_code(account(chain.state, raw(program["address"])).code_hash)
                need(code and code == raw(program["runtime" if issue == 6 else "code"]), "runtime")
            restore = (value, chain.branch())
            snapshots += 1
            if issue == 7 and pair is None:
                pair = orders(chain, submissions[4:6])
        elif method == "evm_revert":
            need(restore and args[0] == restore[0] and value is True and not paired, "restore")
            chain = restore[1]
            restore = None
        elif method == "eth_sendRawTransaction":
            # Read an already recorded input. Never contact a node.
            row = saved[index]
            index += 1
            need(row["hash"] == value and row["raw"] == args[0], "raw order")
            if visit is not None and index > 17:
                visit(index-1, chain.branch(), raw(codes["probe"]["address"]), decode(row)[1], row["label"])
            gate = row["label"] == GATE
            if gate:
                prior = chain.branch()
            result = chain.run(row, empty_gate=gate,
                               probe=raw(codes["probe"]["address"]) if issue == 6 and len(txs) >= 17 else None)
            txs.append(result)
            if gate:
                need(issue == 6 and result["type"] == 4 and difference is None, "initial authority")
                address = chain.authority
                need(account(prior.state, address).balance == 0, "empty control")
                trials = [result["gas"]]
                for amount in (1,2):
                    variant = prior.branch()
                    fund(variant.state, address, amount)
                    trials.append(variant.run(row)["gas"])
                difference = dict(label=GATE, recorded=num(row["receipt"]["gasUsed"]),
                                  openingWei=[0,1,2], computedGas=trials, prestateKnown=False)
        elif method == "eth_getTransactionReceipt" and issue == 7 and value:
            if paired == args[0]:
                paired = None
                continue
            if index and saved[index-1]["hash"] == args[0]:
                continue
            while cursor < len(submissions) and submissions[cursor]["receipt"] is None:
                need(cursor in (8,10,12), "missing worker")
                cursor += 1
            row = submissions[cursor]
            need(restore and args[0] == row["worker"]["rawHash"], "receipt order")
            txs.append(chain.run(row))
            cursor += 1
            if cursor in (5,7):
                second = submissions[cursor]
                paired = second["worker"]["rawHash"]
                txs.append(chain.run(second))
                cursor += 1
        elif method in ("eth_getCode", "eth_getTransactionCount", "eth_getBalance"):
            need(len(args) == 2 and args[1] == "latest", "query scope")
            acct = account(chain.state, raw(args[0]))
            if method == "eth_getCode":
                need(chain.state.get_code(acct.code_hash) == raw(value), "account code")
                stats["CodeQueries"] += 1
            elif method == "eth_getTransactionCount":
                need(num(value) == acct.nonce, "account nonce")
                stats["NonceQueries"] += 1
            else:
                need(num(value) == acct.balance, "balance")
                stats["NativeBalanceQueries"] += 1
        elif method == "eth_call":
            need(len(args) == 2 and args[1] == "latest", "call scope")
            q = args[0]
            result, failed = chain.invoke(raw(q["to"]), raw(q.get("data", "0x")),
                                          raw(q["from"]) if "from" in q else bytes(20),
                                          num(q.get("gas", 0)) or 30000000)
            error = item["response"].get("error")
            need(failed == bool(error) and result == raw(error["data"] if error else value), "call result")
            stats["Calls"] += 1
            stats["ReadReverts"] += int(failed)
        elif method == "eth_getBlockByNumber":
            need(num(value["number"]) == chain.height, "query height")
            chain.at = num(value["timestamp"])
        elif method == "evm_increaseTime":
            jump = num(args[0])
        elif method == "evm_mine" and jump:
            chain.at += jump
            chain.height += 1
            jump = 0
        elif method == "eth_chainId":
            need("result" not in item.get("response", {}) or num(value) == 31337, "chain id")
        elif method not in ("eth_getTransactionReceipt", "eth_getTransactionByHash", "web3_clientVersion",
                            "debug_traceTransaction", "evm_setAutomine", "anvil_dropTransaction", "evm_mine"):
            raise ValueError("unhandled trace method " + method)
    counts = (len(txs), sum(t["exact"] for t in txs), sum(t["type"] == 4 for t in txs), snapshots)
    need(counts == ((43,42,10,10) if issue == 6 else (38,38,0,13)), "totals")
    need(index == len(saved) and cursor == len(submissions) and not paired and not restore, "completion")
    need(tuple(stats.values()) == ((752, 8, 84, 80, 0) if issue == 6 else (1984, 7, 3, 15, 82)), "query totals")
    need(sum(1 for x in txs if x["action"]) == (14 if issue == 6 else 23), "actions")
    return dict(reads=stats, inputSHA256=FIXTURES[issue][0], transactions=len(txs), matchedReceiptFields=counts[1],
                setCode=counts[2], snapshots=snapshots, gap=difference, alternateOrders=pair, receipts=txs)


def main(args):
    strict = len(args) == 3 and args[2] == "--require-exact"
    need(strict or len(args) == 2, "arguments")
    wallet = run(6, Path(args[0]))
    routes = run(7, Path(args[1]))
    need(wallet["gap"] and routes["alternateOrders"], "missing cases")
    if strict:
        print("INCOMPLETE. Original #6 first authorization gas differs.", file=sys.stderr)
        sys.exit(2)
    print(json.dumps(dict(scope="LOCAL_EELS_PRAGUE_ONLY", wallet=wallet, routes=routes,
                          allReceiptsMatched=False, publicInclusion=False, originalOpeningStateKnown=False,
                          independentCustody=False, publicRelease=False), indent=2))


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except (OSError, ValueError, TypeError, KeyError, IndexError, OverflowError):
        print("INCOMPLETE. Check the pinned public archives, execution version and observed results.", file=sys.stderr)
        sys.exit(2)
