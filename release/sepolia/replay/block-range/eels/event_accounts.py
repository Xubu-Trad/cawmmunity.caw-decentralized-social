"""Rebuild the experimental local ledger from authenticated events.

This is an *eager* allocation model. Compute each recipient's entire share
at each fee, track how much of it is still pending, never pay it again.
The JavaScript reader waits until settlement to divide a subtree.
All quantities are nonnegative Python integers in the smallest test units.
"""
from collections import defaultdict
from ethereum.crypto.hash import keccak256


def require(value):
    if not value:
        raise ValueError("inconsistent local account history")


def hx(value):
    return "0x" + value.hex()


def word(n):
    return n.to_bytes(32, "big")


def numbers(value, count):
    require(len(value) == 32*count)
    return tuple(int.from_bytes(value[i:i+32], "big") for i in range(0, len(value), 32))


def address(label):
    require(len(label) == 32 and not any(label[:12]))
    return label[12:]


class Name:
    def __init__(self):
        self.owner = bytes(20)
        self.epoch = self.credit = self.stake = self.direct = self.rewards = self.pending = 0
        self.acted = set()


class Earners:
    def __init__(self):
        self.members = []
        self.carries = {}  # identity = (first covered leaf, power-of-two span)
        self.paid = 0

    def touch(self, position):
        # A changed weight discards rounding carry ONLY on its ancestors.
        self.members[position].pending = 0
        for level in range(1, 13):
            span = 1 << level
            self.carries.pop((position // span * span, span), None)

    def resize(self, name, new_weight):
        require(0 <= new_weight < (1 << 128))
        if name.stake:
            index = self.members.index(name)
        else:
            require(new_weight and len(self.members) < 4096)
            index = len(self.members)
            self.members.append(name)
        self.touch(index)
        name.stake = new_weight
        if not new_weight:
            # The last member moves into the vacated slot. The right-most
            # member also realizes its share of already distributed income.
            self.touch(len(self.members)-1)
            self.members[index] = self.members[-1]
            self.members.pop()
        require(sum(a.stake for a in self.members) < (1 << 128))

    def allocate(self, owner, value, eligible):
        totals = [0]
        excluded = []
        for i, name in enumerate(self.members):
            skip = name.owner == owner
            if skip:
                excluded.append(i)
                self.touch(i)
            totals.append(totals[-1] + (0 if skip else name.stake))
        require(eligible == totals[-1] > 0 and value > 0)

        def distribute(first, width, amount):
            if not amount:
                return
            if width == 1:
                a = self.members[first]
                require(a.stake and a.owner != owner)
                a.credit += amount
                a.rewards += amount
                a.pending += amount
                return
            middle = first + width//2
            weight = totals[min(first+width, len(self.members))] - totals[first]
            left = totals[min(middle, len(self.members))] - totals[first]
            key = first, width
            carry = self.carries.get(key, 0)
            require(0 <= carry < weight and 0 <= left <= weight)
            share, self.carries[key] = divmod(left*amount+carry, weight)
            distribute(first, width//2, share)
            distribute(middle, width//2, amount-share)

        distribute(0, 1 << (len(self.members)-1).bit_length(), value)
        for i in excluded:
            self.touch(i)
        self.paid += value


ZERO = bytes(20)
UNIT = 10**18
SUPPLY = 2000000000000 * 10000 * UNIT
TRANSFER, APPROVE, APPLY, PUBLISH, PAID, POOL = (keccak256(x) for x in (
    b"Transfer(address,address,uint256)", b"Approval(address,address,uint256)",
    b"Applied(uint256,uint256,uint8,uint256,bytes32,uint256)",
    b"Publish(bytes32,uint256,address,uint256,string)",
    b"Paid(uint256,uint256,bool)", b"PoolReward(uint256,uint256)"))
RULES = {4: ("publish", 5000, 0), 5: ("like", 2000, 1600),
         6: ("recaw", 4000, 2000), 7: ("follow", 30000, 24000)}


class Accounts:
    def __init__(self, roles):
        self.currency, self.registry, self.pool, self.wallet = roles
        self.names = {}
        self.shares = Earners()
        self.tokens = defaultdict(int)
        self.issued = self.backing = self.surplus = self.failed = 0
        self.posts = {}
        self.events = []
        self.ownership = []

    def change(self, height, log):
        _, old, new, key = log.topics
        old, new = address(old), address(new)
        require(not log.data and any(key) and new != ZERO)
        if old == ZERO:
            require(key not in self.names and len(self.names) < 4096)
            self.names[key] = Name()
        a = self.names[key]
        require(a.owner == old)
        if new != old:
            a.owner = new
            a.epoch += 1
            self.ownership.append((height, key, a.epoch))

    def movement(self, event, effects):
        _, sender, receiver = event.topics
        sender, receiver = address(sender), address(receiver)
        amount, = numbers(event.data, 1)
        require(amount > 0 and receiver != ZERO)
        if sender == ZERO:
            require(not self.issued and amount == SUPPLY and receiver == self.currency)
            self.issued = amount
        else:
            require(self.tokens[sender] >= amount)
            self.tokens[sender] -= amount
        self.tokens[receiver] += amount
        for direction, condition, party in (("deposit", receiver == self.pool, sender),
                                            ("withdraw", sender == self.pool, receiver)):
            if condition:
                require(direction not in effects)
                effects[direction] = party, amount

    def publication(self, log, actor, name, height, block):
        _, ident, published, writer = log.topics
        epoch, offset, length = numbers(log.data[:96], 3)
        require(published == actor and address(writer) == name.owner and epoch == name.epoch)
        require(0 < length <= 8192 and offset == 64 and len(log.data) == 96 + 32*((length+31)//32))
        require(not any(log.data[96+length:]))
        body = log.data[96:96+length]
        sequence = len(self.posts)+1
        expected = keccak256(word(11155111) + self.pool.rjust(32, b"\0") + word(sequence)
                             + actor + word(epoch) + keccak256(body))
        require(ident == expected and sequence <= 2048 and ident not in self.posts)
        self.posts[ident] = dict(ID=hx(ident), Block=height, Sequence=sequence, Writer=hx(name.owner),
                                 Epoch=str(epoch), Body=body.decode("utf8"), token=hx(actor),
                                 likes=0, reCAWs=0, blockHash=block)
        return ident

    def social(self, pos, actor, op, amount, ref, epoch, effects):
        height, block, index = pos
        name = self.names[actor]
        kind, fee, income = RULES[op]
        income *= UNIT
        require(amount == fee*UNIT)
        require(len(effects[POOL].topics) == 1)
        portion, eligible = numbers(effects[POOL].data, 2)
        require(portion == amount-income)
        recipient = holder = pay_epoch = post = None
        if op == 4:
            post = hx(self.publication(effects[PUBLISH], actor, name, height, block))
        else:
            _, key = effects[PAID].topics
            paid, staked = numbers(effects[PAID].data, 2)
            peer = self.names[key]
            require(peer.owner != name.owner and peer.epoch == epoch and paid == income and staked == 0)
            require((op, ref) not in name.acted)
            name.acted.add((op, ref))
            if op == 7:
                require(ref == key)
            else:
                require(self.posts[ref]["token"] == hx(key))
                self.posts[ref]["likes" if op == 5 else "reCAWs"] += 1
                post = hx(ref)
            peer.credit += paid
            peer.direct += paid
            recipient, holder, pay_epoch = hx(key), hx(peer.owner), str(peer.epoch)
        self.shares.allocate(name.owner, portion, eligible)
        self.events.append(dict(height=height, blockHash=block, receiptIndex=index, kind=kind,
                                actor=hx(actor), actorHolder=hx(name.owner), actorEpoch=str(name.epoch),
                                post=post, recipient=recipient, recipientHolder=holder, recipientEpoch=pay_epoch,
                                charge=str(amount), direct=str(income), pool=str(portion)))

    def act(self, pos, effects):
        event = effects.pop(APPLY)
        _, actor = event.topics
        name = self.names[actor]
        epoch, op, value, target, other_epoch = numbers(event.data, 5)
        require(epoch == name.epoch and value > 0 and 0 <= op <= 7)
        if op <= 4:
            require(not target and not other_epoch)
        expect = {0: {"deposit"}, 1: {"withdraw"}, 2: set(), 3: set(), 4: {PUBLISH, POOL}}
        require(effects.keys() == expect.get(op, {POOL, PAID}))
        if op == 0:
            require(effects["deposit"] == (name.owner, value))
            self.backing += value
            name.credit += value
        elif op == 3:
            self.shares.resize(name, name.stake - value)
            name.credit += value
        else:
            require(name.credit >= value)
            name.credit -= value
            name.pending = 0
            if op == 1:
                require(effects["withdraw"] == (name.owner, value))
                self.backing -= value
            elif op == 2:
                self.shares.resize(name, name.stake + value)
            else:
                self.social(pos, actor, op, value, word(target), other_epoch, effects)

    def apply(self, pos, success, logs):
        if not success:
            require(pos[0] > 4 and not logs)
            self.failed += 1
            return
        effects = {}
        for log in logs:
            tag = log.topics[0]
            if log.address == self.registry and tag == TRANSFER:
                require(APPLY not in effects)
                self.change(pos[0], log)
            elif log.address == self.currency and tag == TRANSFER:
                self.movement(log, effects)
            elif log.address == self.currency and tag == APPROVE:
                require(len(log.topics) == 3 and len(log.data) == 32)
            else:
                require(log.address == self.pool and tag in (APPLY, PAID, PUBLISH, POOL)
                        and APPLY not in effects and tag not in effects)
                effects[tag] = log
        if APPLY in effects:
            self.act(pos, effects)
        else:
            require(set(effects) <= {"deposit"})
            if effects:
                self.surplus += effects["deposit"][1]
        require(self.backing >= 0 and self.tokens[self.pool] == self.backing+self.surplus)

    def totals(self):
        require(self.issued == SUPPLY and sum(self.tokens.values()) == SUPPLY)
        names = self.names.values()
        require(all(0 <= a.pending <= min(a.credit, a.rewards) for a in names))
        require(sum(a.credit + a.stake for a in names) == self.backing)
        require(sum(a.rewards for a in names) == self.shares.paid)
        require(sum(a.stake > 0 for a in names) == len(self.shares.members))
        received = defaultdict(int)
        for event in self.events:
            if event["recipient"]:
                received[event["recipient"]] += int(event["direct"])
        require(all(received[hx(k)] == a.direct for k, a in self.names.items()))
