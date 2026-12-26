"""Independent EIP-155 legacy transfer validation and exact fee accounting."""
from dataclasses import dataclass, replace

from eth_keys import keys
from eth_keys.constants import SECPK1_N
from eth_keys.exceptions import BadSignature, ValidationError
import rlp

from common import EMPTY_CODE, EMPTY_TRIE, Rejected, decode_rlp, digest, encoded, keccak, number, raw, require, uint


@dataclass(frozen=True)
class Transaction:
    hash: bytes
    chain_id: int
    sender: bytes
    nonce: int
    gas_price: int
    gas_limit: int
    recipient: bytes
    value: int
    data: bytes


def signed_legacy(encoded):
    require(encoded and encoded[0] >= 0xc0, "UNSUPPORTED_TRANSACTION_TYPE")
    fields = decode_rlp(encoded)
    require(len(fields) == 9 and all(type(i) is bytes for i in fields)
            and rlp.encode(fields) == encoded, "NONCANONICAL_TRANSACTION")
    nonce, price, gas, to, value, data, v, r, s = fields
    require(len(to) == 20, "UNSUPPORTED_RECIPIENT_LENGTH_OR_CREATION")
    v, r, s = map(number, (v, r, s))
    require(v >= 35, "EIP155_REQUIRED")
    chain_id, parity = divmod(v - 35, 2)
    require(chain_id == 31337, "CHAIN_ID_MISMATCH")
    require(0 < r < SECPK1_N and 0 < s <= SECPK1_N // 2, "SIGNATURE_RANGE")
    message = keccak(rlp.encode(fields[:6] + [chain_id, 0, 0]))
    try:
        sig = keys.Signature(vrs=(parity, r, s))
        public = sig.recover_public_key_from_msg_hash(message)
        require(public.verify_msg_hash(message, sig), "INVALID_SIGNATURE")
    except (BadSignature, ValidationError) as exc:
        raise Rejected("INVALID_SIGNATURE") from exc
    return Transaction(keccak(encoded), chain_id, public.to_canonical_address(), number(nonce, 64),
                       number(price), number(gas, 64), to, number(value), data)


@dataclass(frozen=True)
class Account:
    nonce: int
    balance: int
    storage_root: bytes
    code_hash: bytes

    def rlp(self):
        return rlp.encode([self.nonce, self.balance, self.storage_root, self.code_hash])


@dataclass(frozen=True)
class Change:
    address: bytes
    old: Account
    new: Account


@dataclass(frozen=True)
class Delta:
    parent_root: bytes
    transaction_hash: bytes
    context_sha256: str
    gas_used: int
    effective_gas_price: int
    total_fee: int
    base_fee_burn: int
    beneficiary_tip: int
    changes: tuple[Change, ...]


def derive(tx, context, accounts):

    parent = raw(context["parent_state_root"], 32)
    beneficiary = raw(context["fee_recipient"], 20)
    require(tx.hash == raw(context["transaction_hash"], 32) and
            tx.chain_id == context["chain_id"], "TRANSACTION_CONTEXT_BINDING")
    addresses = (tx.sender, tx.recipient, beneficiary)
    require(len(set(addresses)) == 3, "ACCOUNT_ALIASING")
    require(not 1 <= int.from_bytes(tx.recipient) <= 9, "PRECOMPILE_RECIPIENT")
    require(tx.data == b"", "UNSUPPORTED_CALLDATA")
    require(tx.value > 0, "NONPOSITIVE_TRANSFER")
    require(set(accounts) == set(addresses), "WITNESS_PARTICIPANTS")
    require(all(a.code_hash == EMPTY_CODE and a.storage_root == EMPTY_TRIE
                for a in accounts.values()), "UNSUPPORTED_CODE_OR_STORAGE")
    sender, destination, miner = (accounts[a] for a in addresses)
    require(tx.nonce == sender.nonce < (1 << 64) - 1, "NONCE_MISMATCH_OR_OVERFLOW")

    gas = 21000  # London legacy call with empty calldata and no access list.
    require(gas <= tx.gas_limit <= context["block_gas_limit"], "GAS_LIMIT")
    base = context["base_fee"]
    require(base <= tx.gas_price, "GAS_PRICE_BELOW_BASE_FEE")
    require(sender.balance >= tx.value + tx.gas_limit * tx.gas_price, "UPFRONT_FUNDS")
    fee = gas * tx.gas_price
    burn = gas * base
    tip = fee - burn
    new = (
        replace(sender, nonce=sender.nonce + 1, balance=uint(sender.balance - tx.value - fee)),
        replace(destination, balance=uint(destination.balance + tx.value)),
        replace(miner, balance=uint(miner.balance + tip)),
    )
    require(all(a.nonce or a.balance for a in new), "UNSUPPORTED_TOUCHED_ACCOUNT_DELETION")
    require(sum(a.balance for a in new) + burn == sum(a.balance for a in accounts.values()),
            "BALANCE_CONSERVATION")
    changes = tuple(Change(address, accounts[address], account) for address, account in zip(addresses, new))

    return Delta(parent, tx.hash, digest(encoded(context)), gas, tx.gas_price, fee, burn, tip, changes)
