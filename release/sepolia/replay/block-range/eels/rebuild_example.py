"""A second reading of the invented receipts for the public receiving check.

This verifies no transaction body. The example has genuinely constructed
storage and receipts but deliberately unusable transaction identifiers.
Use the locked public examples only.
"""
import json
import sys
import runpy
from pathlib import Path

here = Path(__file__).resolve().parent
app = runpy.run_path(str(here / "activity_reader.py"))
word = runpy.run_path(str(here / "replay_slots.py"))["comparison"]
archive, ledger = app["archive"], app["accounts"]
need, hx = archive["need"], archive["hx"]
binding = "c8e87a9c601b9a3aab6e56a7a85ee2e0985c56a3b4f61b0a9210b86898ff3aee"
ends = {
    12: "0xf008ff1933a050c9560a9cf9e34dcb3cc1fe4d847fbcc38ee426a472d0959a9b",
    14: "0xb8fca15de7f593ab8a5fc4df28121f90184770409202e62939544541583ab79b"
}


def values(folder):
    for kind in ("blocks", "receipts", "proofs"):
        name = folder / (kind + ".ndjson")
        need(not name.is_symlink() and name.is_file() and name.stat().st_size <= 2*1024*1024, "example")
        for line in name.read_bytes().splitlines():
            item = json.loads(line)
            yield from item if isinstance(item, list) else [item]


def snapshot(book, n, block, count, gas, transitions):
    accounts = {}
    for token, a in book.names.items():
        posts = [p for p in book.posts.values() if p["token"] == hx(token)]
        accounts[token] = dict(tokenId=hx(token), owner=hx(a.owner), Epoch=str(a.epoch),
                               Credit=str(a.credit), Stake=str(a.stake), Direct=str(a.direct),
                               Pending=str(a.pending), Rewards=str(a.rewards), posts=posts)
    return dict(height=n, head=block, transactions=count, reverted=book.failed, gas=gas,
                totalCredit=str(sum(a.credit for a in book.names.values())),
                totalStaked=str(sum(a.stake for a in book.names.values())),
                escrow=str(book.tokens[book.pool]), walletTokens=str(book.tokens[book.wallet]),
                names=accounts, ownership=transitions)


def run(argv):
    need(not sys.flags.optimize and (not argv or (len(argv) == 2 and argv[0] == "--extended")), "arguments")
    folder = Path(argv[1]) if argv else here.parent / "logbook" / "example"
    end = 14 if argv else 12
    records = list(values(folder))
    roles, rows = archive["verify"](iter(records), end, ends[end], binding)
    used = {int(h["number"], 16): int(h["gasUsed"], 16) for h in records if "number" in h}
    book = ledger["Accounts"](roles)
    transitions, result = [], {}
    gas = count = 0
    for n, (block, batch) in enumerate(rows, 1):
        gas += used[n]
        for i, (ok, logs) in enumerate(batch):
            book.apply((n, block, i), ok, logs)
            count += 1
            for event in logs:
                if event.address == book.registry and event.topics[0] == ledger["TRANSFER"]:
                    _, old, new, key = event.topics
                    if old != new:
                        transitions.append(dict(Block=n, ID=hx(key), From=hx(old[-20:]), To=hx(new[-20:])))
        if n >= 11:
            book.totals()
            need(len(transitions) == len(book.ownership), "holder changes")
            result[n] = word(snapshot(book, n, block, count, gas, transitions))
    return dict(scope="INVENTED_RECEIPT_COMPARISON", transactionsExecuted=False, checked=result)


if __name__ == "__main__":
    try:
        print(json.dumps(run(sys.argv[1:]), indent=2))
    except Exception:
        sys.exit("INCOMPLETE. Check the public example and the pinned Python reader.")
