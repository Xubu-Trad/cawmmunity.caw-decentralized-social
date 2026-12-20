"""Offline public activity and balances from ordinary local archive records.

No JavaScript, browser state, provider index, selected-name request, raw
transaction bodies, database, signing, transfer or key input. This reads
public activity. It never restores access to someone else's account.
"""
import copy
import json
from pathlib import Path
import re
import runpy
import sys
import unicodedata

base = Path(__file__).parent
archive = runpy.run_path(str(base/"receipt_history.py"))
accounts = runpy.run_path(str(base/"event_accounts.py"))
need, hx, keccak = archive["need"], archive["hx"], archive["keccak"]


def token(name):
    need(re.fullmatch("[a-z0-9]{1,64}", name), "local name")
    return keccak(name.encode("ascii"))


def normal(text):
    return unicodedata.normalize("NFKC", text).lower()


def tag_char(c):
    return c == "_" or unicodedata.category(c)[0] in "LNM"


def tags(text):
    for i, c in enumerate(text):
        if c != "#" or (i and tag_char(text[i-1])):
            continue
        end = i+1
        while end < len(text) and tag_char(text[end]):
            end += 1
        if end > i+1:
            yield text[i:end]


class View:
    def __init__(self, height, rows, binding, book):
        self.height, self.binding = height, binding
        self.heads = [None] + [h for h, _ in rows[:height]]
        self.names = {k: dict(token=hx(k), holderAtView=hx(a.owner), epochAtView=str(a.epoch),
                              credit=str(a.credit), stake=str(a.stake), earnedDirect=str(a.direct),
                              rewards=str(a.rewards), pending=str(a.pending)) for k, a in book.names.items()}
        self.events = list(book.events)
        self.posts = {}
        for entry in reversed(book.posts.values()):
            identity = self.names[bytes.fromhex(entry["token"][2:])]
            self.posts[entry["ID"]] = dict(entry, holderAtView=identity["holderAtView"],
                                            epochAtView=identity["epochAtView"])
        counts = {kind: 0 for kind in ("publish", "like", "recaw", "follow")}
        later = 0
        for event in self.events:
            counts[event["kind"]] += 1
            if event["kind"] in ("like", "recaw"):
                later += event["recipientHolder"] != self.posts[event["post"]]["Writer"]
        self.summary = dict(scope="LOCAL_RECEIPT_ACTIVITY", height=height, end=len(rows), names=len(self.names),
                            counts=counts, failedThroughPoint=book.failed,
                            actionsCreditingDifferentHolderThanWriter=later, directMatched=True,
                            submissionEnabled=False, privateMessaging=False, transactionReplay=False,
                            transactionAssociation=False, publicFinality=False, initialTrustEstablished=False,
                            independentCustody=False, signingAuthorityRecovered=False)
        self.transfers = list(book.ownership)

    def activity(self, key):
        account = self.names[key]
        value = hx(key)
        inc = [e for e in self.events if e["recipient"] == value]
        out = [e for e in self.events if e["actor"] == value]
        ids = {e["post"] for e in inc + out}
        return copy.deepcopy(dict(account, incoming=inc[::-1], outgoing=out[::-1],
                             followers=[e["actor"] for e in inc if e["kind"] == "follow"],
                             following=[e["recipient"] for e in out if e["kind"] == "follow"],
                             posts=[p for k, p in self.posts.items() if k in ids]))

    def find(self, query):
        term = normal(query.strip())
        need(term and len(query.encode("utf8")) <= 2048, "search")
        if term.startswith("@"):
            author = hx(token(term[1:]))
            def match(p):
                return p["token"] == author
        elif term.startswith("#"):
            need(len(term) > 1 and all(tag_char(c) for c in term[1:]), "tag")
            def match(p):
                return term in tags(normal(p["Body"]))
        else:
            def match(p):
                return term in normal(p["Body"])
        return [dict(p) for p in self.posts.values() if match(p)]

    def bookmark(self, post_id):
        return "/".join(("caw1", self.binding, self.posts[post_id]["blockHash"], post_id))

    def resolve(self, reference):
        need(re.fullmatch(r"caw1/[0-9a-f]{64}/0x[0-9a-f]{64}/0x[0-9a-f]{64}", reference), "reference")
        ident = reference.split("/")[-1]
        if ident in self.posts and self.bookmark(ident) == reference:
            return {"available": True, "post": dict(self.posts[ident])}
        return {"available": False}

    def inbox(self, key, cursor=None):
        # A cursor is a disposable bookmark, never an authenticated read
        # receipt. Bind to the prior block, the program set and the epoch.
        name = self.names[key]
        epoch = name["epochAtView"]
        new = "/".join(("caw-inbox1", self.binding, name["token"], epoch, str(self.height), self.heads[-1]))
        start = 0
        if cursor is not None:
            need(re.fullmatch(r"caw-inbox1/[0-9a-f]{64}/0x[0-9a-f]{64}/[1-9][0-9]{0,8}/"
                              r"[1-9][0-9]{0,3}/0x[0-9a-f]{64}", cursor), "cursor")
            _, binding, identity, old_epoch, earlier, head = cursor.split("/")
            start = int(earlier)
            if (identity != name["token"] or binding != self.binding or old_epoch != epoch
                    or start > self.height or start < 5 or self.heads[start] != head
                    or not any(n <= start and k == key and str(e) == epoch for n, k, e in self.transfers)):
                return dict(resetRequired=True)
        # Activity history spans transfers. A new holder gets no inherited
        # 'new' indicators from an earlier owner's time.
        items = [dict(e) for e in reversed(self.events) if e["recipient"] == name["token"]
                 and e["recipientEpoch"] == epoch and e["height"] > start]
        return dict(resetRequired=False, cursor=new, incoming=items)


def rebuild(records, end, tip, binding, points):
    need(1 <= len(points) <= 16 and len(set(points)) == len(points) and
         all(type(n) is int and 5 <= n <= end for n in points), "viewpoints")
    roles, rows = archive["verify"](records, end, tip, binding)
    ledger = accounts["Accounts"](roles)
    views = {}
    for n, (block, batch) in enumerate(rows, 1):
        for i, (ok, logs) in enumerate(batch):
            ledger.apply((n, block, i), ok, logs)
        if n in points or n == end:
            ledger.totals()
            if n in points:
                views[n] = View(n, rows, binding, ledger)
    return views


def select(view, op, value):
    if op == "activity":
        return view.activity(token(value))
    if op == "inbox":
        name, *rest = value.split(" ")
        need(len(rest) <= 1, "one cursor")
        return view.inbox(token(name), *rest)
    return {"find": view.find, "save": view.bookmark, "open": view.resolve}[op](value)


def run(args):
    op, point, last, tip, binding, *files = args
    need(not sys.flags.optimize and op in ("summary", "activity", "find", "save", "open", "inbox")
         and all(re.fullmatch("[1-9][0-9]{0,3}", n) for n in (point, last)), "arguments")
    height = int(point)
    candidate = rebuild(archive["raw_records"](files), int(last), tip, binding, [height])[height]
    answer = dict(candidate.summary)
    if op != "summary":
        need(not sys.stdout.isatty(), "redirect local results")
        raw = sys.stdin.buffer.read(2051).decode("utf8")
        value = raw.removesuffix("\n").removesuffix("\r")
        need(0 < len(value.encode("utf8")) <= 2048 and len(raw.encode("utf8")) <= 2050
             and not re.search(r"[\x00-\x1f\x7f]", value), "query")
        answer["localResult"] = select(candidate, op, value)
    return json.dumps(answer, ensure_ascii=True, separators=(",", ":"))


if __name__ == "__main__":
    try:
        print(run(sys.argv[1:]))
    except Exception:
        print("INCOMPLETE. Check the local receipts, archive anchors and selection.", file=sys.stderr)
        sys.exit(2)
