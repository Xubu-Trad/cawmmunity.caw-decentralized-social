"""Second accounting pass for the two-name trial. No I/O or selector.

Use only after replay_check has verified the frozen receipt and storage
proofs. In this profile there is only one possible non-payer at a social
action. Derive the payout directly. Never extrapolate to a larger pool.
"""
import hashlib
import json
import re

HEIGHTS = (20, 21, 23, 24, 27, 28, 30)
ZERO = "0x" + "0" * 40
UNIT = 10**18
FEES = (5000, 2000, 4000, 30000)
DIRECT = (0, 1600, 2000, 24000)
KINDS = ("publish", "like", "recaw", "follow")
# Keccak-256 of the six ABI signatures in the frozen trial ledger.
TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef"
APPROVAL = "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925"
ACTION = "0x1f4cde791bfb6a249053d8bf6295ef5bde8176cc6d1fc0f8371c6c4f96c3ac57"
PUBLISH = "0xeeba274c31a1712da1b8d19e6a0a1d1922c85f94638c289e0a22d8fce468c638"
PAID = "0xa4947cda18837d702bbbd08a6b36069130e2c76b97daf286f95300b3149eab86"
REWARD = "0x045addd47d9f627f660875034265ccabb6ded4eca86b22546635b2ae192767ac"


def need(test):
    if not test:
        raise ValueError()


def unique(pairs):
    out = dict(pairs)
    need(len(out) == len(pairs))
    return out


def decode(b):
    return json.loads(b.decode("utf-8"), object_pairs_hook=unique,
                      parse_constant=lambda _: need(False))


def unpack(b):
    row = decode(b)
    if isinstance(row, dict):
        need(row.get("jsonrpc") == "2.0" and set(row) <= {"jsonrpc", "id", "result"})
        row = row["result"]
    need(isinstance(row, list))
    return row


def fixed(s, size):
    need(type(s) is str and len(s) == 2 + 2 * size and re.fullmatch("0x[0-9a-f]*", s))
    return s


def addr(s):
    need(fixed(s, 32).startswith("0x" + "0" * 24))
    return "0x" + s[-40:]


def words(raw, n):
    fixed(raw, n * 32)
    return [int(raw[i:i+64], 16) for i in range(2, len(raw), 64)]


class Name:
    def __init__(self):
        self.owner = ZERO
        self.epoch = self.credit = self.stake = self.direct = self.income = self.pending = 0
        self.writers = []
        self.seen = set()

    def totals(self):
        # Credit includes pending earnings. Never add past earnings twice.
        return [str(x) for x in (self.credit, self.stake, self.direct, self.income, self.pending)]


class Trial:
    def __init__(self, roles, *, with_publications=False):
        self.asset, self.registry, self.pool, self.wallet = [fixed(v[0], 20) for v in roles]
        need(len({self.asset, self.registry, self.pool, self.wallet, ZERO}) == 5)
        self.accounts, self.balances, self.posts = {}, {}, {}
        self.transfers, self.changes, self.actions = [], [], []
        self.publications = [] if with_publications else None
        self.receipts = self.failed = self.applied = self.moves = 0
        self.deposits = self.withdrawals = self.surplus = self.issued = 0

    def change(self, n, index, t):
        before, after, token = addr(t[1]), addr(t[2]), t[3]
        need(int(token, 16) > 0 and after != ZERO)
        if before == ZERO:
            need(token not in self.accounts and len(self.accounts) < 2)
            self.accounts[token] = Name()
        a = self.accounts[token]
        need(a.owner == before)
        if before == after:
            return
        self.transfers.append([n, token, before, after])
        if before != ZERO:
            self.changes.append([n, index, token, before, after, str(a.epoch+1), *a.totals(),
                                 len(a.writers), a.credit + a.stake > 0,
                                 (before, a.epoch) in a.writers])
        a.owner, a.epoch = after, a.epoch + 1

    def coins(self, t, data):
        sender, receiver = addr(t[1]), addr(t[2])
        value, = words(data, 1)
        need(value > 0 and receiver != ZERO)
        if sender == ZERO:
            need(self.moves == 0 and receiver == self.asset and value == 2_000_000_000_000 * 10000 * UNIT)
            self.issued = value
        else:
            need(self.balances[sender] >= value)
            self.balances[sender] -= value
        self.balances[receiver] = self.balances.get(receiver, 0) + value
        self.moves += 1
        need(len(self.balances) <= 64)
        return sender, receiver, value

    def publish(self, n, token, record):
        t, body = record
        a = self.accounts[token]
        need(len(t) == 4 and t[2] == token and addr(t[3]) == a.owner)
        epoch, offset, length = words(body[:194], 3)
        need(epoch == a.epoch and offset == 64 and 0 < length <= 8192)
        size = (length + 31) // 32 * 32
        fixed(body, size + 96)
        payload = bytes.fromhex(body[194:])
        need(not any(payload[length:]))
        content = payload[:length]
        content.decode("utf-8")
        need(t[1] not in self.posts and len(self.posts) < 4)
        # Exact token and ABI bytes only. The optional Go process never
        # receives the topic containing the answer or a claimed sequence.
        if self.publications is not None:
            self.publications.append((bytes.fromhex(token[2:]), bytes.fromhex(body[2:])))
        a.writers.append((a.owner, epoch))
        self.posts[t[1]] = [len(self.posts)+1, n, t[1], token, a.owner, str(epoch),
                            hashlib.sha256(content).hexdigest()]
        return t[1]

    def social(self, n, index, token, op, fee, target, epoch, effects):
        k = op - 4
        need(fee == FEES[k] * UNIT and len(self.accounts) == 2)
        a = self.accounts[token]
        person = holder = period = post = None
        amount = DIRECT[k] * UNIT
        if k == 0:
            post = self.publish(n, token, effects[PUBLISH])
        else:
            key = "0x%064x" % target
            if k == 3:
                person = key
            else:
                post = key
                person = self.posts[key][3]
            b = self.accounts[person]
            holder, period = b.owner, str(b.epoch)
            labels, data = effects[PAID]
            need(len(labels) == 2 and labels[1] == person and words(data, 2) == [amount, 0])
            need(holder != a.owner and b.epoch == epoch and (op, key) not in a.seen)
            a.seen.add((op, key))
            b.credit += amount
            b.direct += amount
        labels, raw = effects[REWARD]
        share, weight = words(raw, 2)
        # Derive eligibility from holders at the time of payment. With two
        # names the sole eligible stake receives the entire pool amount.
        eligible = [b for b in self.accounts.values() if b.owner != a.owner and b.stake]
        need(len(labels) == 1 and len(eligible) == 1 and eligible[0].stake == weight)
        need(share == fee - amount and share > 0)
        payee = eligible[0]
        payee.credit += share
        payee.income += share
        payee.pending += share
        self.actions.append([n, index, KINDS[k], token, a.owner, str(a.epoch), post, person,
                             holder, period, str(fee), str(amount), str(share)])

    def apply(self, n, index, effects, incoming, outgoing):
        t, body = effects[ACTION]
        need(len(t) == 2)
        token = t[1]
        a = self.accounts[token]
        epoch, op, value, target, recipient_epoch = words(body, 5)
        need(0 <= op <= 7 and a.epoch == epoch and value > 0)
        if op <= 4:
            need(target == recipient_epoch == 0)
        need((op == 0) == bool(incoming) and (op == 1) == bool(outgoing))
        need((op == 4) == (PUBLISH in effects) and (op > 4) == (PAID in effects))
        need((op >= 4) == (REWARD in effects))
        if op == 0:
            need(incoming == (a.owner, value))
            self.deposits += value
            a.credit += value
        else:
            # Spending or changing stake settles the actor's pending share.
            a.pending = 0
            if op == 3:
                need(a.stake >= value)
                a.credit += value
                a.stake -= value
            else:
                need(a.credit >= value)
                a.credit -= value
                if op == 1:
                    need(outgoing == (a.owner, value))
                    self.withdrawals += value
                elif op == 2:
                    a.stake += value
                    need(a.stake < 1 << 128)
                else:
                    self.social(n, index, token, op, value, target, recipient_epoch, effects)
        self.applied += 1

    def receipt(self, n, index, row):
        need(row["blockNumber"] == hex(n) and row["transactionIndex"] == hex(index))
        need(row["status"] in ("0x0", "0x1") and row["type"] in ("0x0", "0x1", "0x2"))
        logs = row["logs"]
        need(type(logs) is list and len(logs) <= 128 and self.receipts < 30)
        self.receipts += 1
        if row["status"] == "0x0":
            need(n > 4 and not logs)
            self.failed += 1
            return
        effects, incoming, outgoing = {}, None, None
        for log in logs:
            src, t, body = log["address"], log["topics"], log["data"]
            need(type(t) is list and 1 <= len(t) <= 4 and all(fixed(v, 32) for v in t))
            if src == self.registry:
                need(ACTION not in effects and t[0] == TRANSFER and len(t) == 4 and body == "0x")
                self.change(n, index, t)
            elif src == self.asset and t[0] == TRANSFER:
                need(len(t) == 3)
                sender, receiver, value = self.coins(t, body)
                if receiver == self.pool:
                    need(incoming is None)
                    incoming = sender, value
                if sender == self.pool:
                    need(outgoing is None)
                    outgoing = receiver, value
            elif src == self.asset and t[0] == APPROVAL:
                need(len(t) == 3 and fixed(body, 32))
            else:
                need(src == self.pool and t[0] in (ACTION, PUBLISH, PAID, REWARD))
                need(ACTION not in effects and t[0] not in effects)
                effects[t[0]] = t, body
        if ACTION in effects:
            self.apply(n, index, effects, incoming, outgoing)
        else:
            need(not effects and outgoing is None)
            if incoming:
                self.surplus += incoming[1]
        need(self.balances.get(self.pool, 0) == self.deposits - self.withdrawals + self.surplus)

    def snapshot(self, n):
        accounts = [[key, a.owner, str(a.epoch), *a.totals(), len(a.writers)]
                    for key, a in sorted(self.accounts.items())]
        total = sum(a.credit for a in self.accounts.values())
        staked = sum(a.stake for a in self.accounts.values())
        need(total + staked == self.deposits - self.withdrawals)
        need(sum(self.balances.values()) == self.issued > 0)
        values = (self.deposits, self.withdrawals, self.surplus, self.issued,
                  self.balances.get(self.wallet, 0), total, staked, self.balances.get(self.pool, 0))
        return [n, self.receipts, self.failed, self.applied, self.moves, *map(str, values),
                [[k, str(v)] for k, v in sorted(self.balances.items())], accounts]


def project(card, batches, *, with_publications=False):
    need(0 < len(card) <= 4096 and 0 < len(batches) <= 8 << 20)
    cfg = decode(card)
    need(cfg["schema"] == "caw/local-funded-edges/1" and cfg["last"][0] == 30)
    model = Trial(cfg["roles"], with_publications=with_publications)
    by_height, states = {}, []
    raw = batches.split(b"\n")
    need(len(raw) <= 64)
    for one in raw:
        if not one.rstrip(b"\r"):
            continue
        group = unpack(one)
        if not group:
            continue
        n = int(group[0]["blockNumber"], 16)
        need(1 <= n <= 30 and n not in by_height and len(group) <= 30)
        by_height[n] = group
    for n in range(1, 31):
        for index, row in enumerate(by_height.get(n, [])):
            model.receipt(n, index, row)
        if n in HEIGHTS:
            states.append(model.snapshot(n))
    need(model.receipts == 30 and len(model.accounts) == 2 and len(model.posts) == 4)
    need(len(model.changes) == 3 and all(m[12] and m[13] for m in model.changes))
    need(sum(all(int(x) for x in m[6:11]) for m in model.changes) == 2)
    posts = [p + [model.accounts[p[3]].owner] for p in model.posts.values()]
    actions = [a + [model.accounts[a[3]].owner, model.accounts[a[7]].owner if a[7] else None]
               for a in model.actions]
    ledger = ["caw/private-ledger/1", states, model.transfers, model.changes, posts, actions]
    if with_publications:
        need(len(model.publications) == 4)
        return ledger, bytes.fromhex(model.pool[2:]), model.publications
    return ledger
