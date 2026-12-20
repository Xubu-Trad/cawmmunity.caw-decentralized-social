"""Read a CAW alpha practice action file with Python 3.10+ and no dependencies.

Independent local arithmetic, not evidence of origin or blockchain ownership.
Use --check for counts, or --statement with output redirected to a private file.
Never enter credentials. A statement includes the original public-practice text.
"""
import json
import re
import sys

UNIT = 10**18
LIMIT = 900_000
FORMAT = "caw.practice.actions/1"
PRICES = (10**12, 240_000_000_000, 60_000_000_000, 6_000_000_000,
          200_000_000, 20_000_000, 10_000_000, 1_000_000)
# Fee and percent directed to the recipient in this trial alone.
RATES = {"publish": (5000, 0), "like": (2000, 80),
         "recaw": (4000, 50), "follow": (30000, 80)}
CASH = 2 * 10**12 * UNIT
WALLETS = "ABC"
QUANTITIES = {"deposit", "withdraw", "stake", "unstake"}
INVALID = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ud800-\udfff]")
# ES whitespace, independent of the Python interpreter's Unicode version.
SPACE = "\t\n\v\f\r \xa0\u1680" + "".join(map(chr, range(0x2000, 0x200b)))
SPACE += "\u2028\u2029\u202f\u205f\u3000\ufeff"


def require(rule):
    if not rule:
        raise ValueError("invalid practice input")


def refuse(_):
    raise ValueError("invalid JSON type")


def integer(token):
    require(len(token) <= 16)
    x = int(token)
    require(0 <= x < 2**53)
    return x


def read(data):
    """Match the public export's exact, compact UTF-8 array format."""
    require(isinstance(data, bytes) and 0 < len(data) <= LIMIT)
    # It is an array of actions, never a dictionary or a nested statement.
    depth = 0
    quoted = escaped = False
    for value in data:
        if escaped:
            escaped = False
        elif value == 92 and quoted:
            escaped = True
        elif value == 34:
            quoted = not quoted
        elif not quoted:
            require(value not in (123, 125))
            if value in (91, 93):
                depth += 1 if value == 91 else -1
                require(0 <= depth <= 4)
    require(depth == 0 and not quoted)
    raw = data.decode("utf-8")
    pair = json.loads(raw, parse_int=integer, parse_float=refuse, parse_constant=refuse)
    require(type(pair) is list and len(pair) == 2 and pair[0] == FORMAT)
    require(type(pair[1]) is list and len(pair[1]) <= 360)
    require(json.dumps(pair, separators=(",", ":"), ensure_ascii=False) == raw)
    return pair[1]


class Shares:
    """Distribute immediately, unlike the browser's deferred reward tree.

    Round at each binary partition in insertion order. Track only fractional
    remainders and the high-water width of the ordered list. Reconstruct which
    earnings are still pending at a given action boundary separately.
    """
    def __init__(self):
        self.names = []
        self.remainders = {}
        self.width = 1

    def changed(self, index):
        # A weight change invalidates the old fractions on that path only.
        self.names[index]["pending"] = 0
        size = 2
        while size <= self.width:
            self.remainders.pop((index // size * size, size), None)
            size *= 2

    def resize(self, name, quantity):
        if not name["stake"]:
            self.names.append(name)
            if len(self.names) > self.width:
                self.width *= 2
        i = self.names.index(name)
        self.changed(i)
        name["stake"] += quantity
        require(name["stake"] >= 0)
        if not name["stake"]:
            # Compact the occupied range. An empty slot inherits no entitlement.
            self.changed(len(self.names) - 1)
            self.names[i] = self.names[-1]
            self.names.pop()

    def distribute(self, payer, amount):
        cumulative = [0]
        excluded = []
        for i, name in enumerate(self.names):
            held = name["owner"] == payer
            if held:
                excluded.append(i)
                self.changed(i)
            cumulative.append(cumulative[-1] + (0 if held else name["stake"]))
        require(cumulative[-1] > 0)
        cumulative.extend([cumulative[-1]] * (self.width - len(self.names)))

        def allocate(start, size, value):
            if not value:
                return
            if size == 1:
                account = self.names[start]
                require(account["owner"] != payer and account["stake"] > 0)
                for field in ("credit", "pending", "rewards"):
                    account[field] += value
                return
            mid = start + size // 2
            den = cumulative[start + size] - cumulative[start]
            num = cumulative[mid] - cumulative[start]
            remainder = self.remainders.get((start, size), 0)
            require(0 <= remainder < den)
            left, self.remainders[start, size] = divmod(value * num + remainder, den)
            allocate(start, size // 2, left)
            allocate(mid, size // 2, value - left)

        allocate(0, self.width, amount)
        for i in excluded:
            self.changed(i)


def replay(rows):
    """Never accept imported balances, owner lists, rewards or post IDs."""
    require(type(rows) is list and len(rows) <= 360)
    cash = {wallet: CASH for wallet in WALLETS}
    accounts, posts, history, done = {}, [], [], set()
    shares = Shares()
    vault = quotes = distributed = direct_total = 0
    for pos, row in enumerate(rows, 1):
        require(type(row) is list and len(row) == 5)
        kind, actor, name, epoch, arg = row
        require(type(kind) is str and type(actor) is str and actor in cash)
        require(type(name) is str and re.fullmatch("[a-z0-9]{1,64}", name))
        require(type(epoch) is int and 0 <= epoch <= 360)
        acct = accounts.get(name)
        amount = cost = direct = pool = 0
        target = None
        if kind == "register":
            require(acct is None and epoch == 0 and arg is None and len(accounts) < 64)
            cost = PRICES[min(len(name), 8) - 1] * UNIT
            quotes += cost
            cash[actor] -= cost
            accounts[name] = acct = dict(name=name, owner=actor, epoch=1, stake=0, direct=0,
                                          credit=0, rewards=0, pending=0)
        else:
            require(acct and acct["owner"] == actor and epoch == acct["epoch"])
            if kind == "transfer":
                require(type(arg) is str and arg in cash and arg != actor)
                acct["owner"] = arg
                acct["epoch"] += 1
            elif kind in QUANTITIES:
                require(type(arg) is str and re.fullmatch("[1-9][0-9]{0,35}", arg))
                amount = int(arg)
                direction = 1 if kind in ("deposit", "unstake") else -1
                acct["credit"] += direction * amount
                if kind in ("stake", "unstake"):
                    shares.resize(acct, -direction * amount)
                else:
                    if kind == "withdraw":
                        acct["pending"] = 0
                    vault += direction * amount
                    cash[actor] -= direction * amount
            else:
                require(kind in RATES)
                rate, percent = RATES[kind]
                cost = rate * UNIT
                direct = cost * percent // 100
                pool = cost - direct
                require(acct["credit"] >= cost)
                acct["credit"] -= cost
                if kind == "publish":
                    require(type(arg) is str and arg.strip(SPACE) and len(arg) <= 420)
                    require(INVALID.search(arg) is None)
                    posts.append(dict(id=len(posts) + 1, name=name, writer=actor,
                                      epoch=epoch, body=arg))
                else:
                    require(type(arg) is list and len(arg) == 2)
                    ref, then = arg
                    require(type(then) is int)
                    if kind == "follow":
                        require(type(ref) is str and ref in accounts)
                        target = ref
                    else:
                        require(type(ref) is int and 1 <= ref <= len(posts))
                        target = posts[ref - 1]["name"]
                    other = accounts[target]
                    require(other["epoch"] == then and other["owner"] != actor)
                    action = kind, name, ref
                    require(action not in done)
                    done.add(action)
                    other["credit"] += direct
                    other["direct"] += direct
                shares.distribute(actor, pool)
                distributed += pool
                direct_total += direct
        require(cash[actor] >= 0 and acct["credit"] >= 0)
        require(sum(cash.values()) + quotes + vault == CASH * len(cash))
        require(sum(a["credit"] + a["stake"] for a in accounts.values()) == vault)
        require(sum(a["rewards"] for a in accounts.values()) == distributed)
        require(sum(a["direct"] for a in accounts.values()) == direct_total)
        history.append(dict(pos=pos, kind=kind, actor=actor, name=name, epoch=epoch,
                            amount=str(amount), total=str(cost), direct=str(direct),
                            pool=str(pool), recipient=target, owner=acct["owner"],
                            wallet=str(cash[actor]), credit=str(acct["credit"])))
    for account in accounts.values():
        for field in ("credit", "stake", "direct", "rewards", "pending"):
            account[field] = str(account[field])
    return dict(balances={k: str(v) for k, v in cash.items()}, accounts=list(accounts.values()),
                posts=posts, journal=history, vault=str(vault), quotes=str(quotes),
                realFunds=False, signing=False, network=None, burnDestination=None, verified=False)


def statement(raw):
    return replay(read(raw))


def main(options):
    if options not in (["--check"], ["--statement"]) or sys.stdin.isatty():
        sys.exit("Read from a practice file on stdin with --check or --statement.")
    show = options == ["--statement"]
    if show and sys.stdout.isatty():
        sys.exit("Redirect private output to a fresh protected location.")
    try:
        result = statement(sys.stdin.buffer.read(LIMIT + 1))
        if not show:
            result = dict(scope="SIMULATION_ONLY", actions=len(result["journal"]),
                          names=len(result["accounts"]), posts=len(result["posts"]),
                          verified=False, signing=False, realFunds=False)
        # ASCII JSON keeps directional overrides and terminal controls inert.
        text = json.dumps(result, ensure_ascii=True, separators=(",", ":"))
    except (ValueError, TypeError, ArithmeticError, LookupError, RecursionError):
        print("INCOMPLETE. Invalid practice history. No statement produced.", file=sys.stderr)
        return 2
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
