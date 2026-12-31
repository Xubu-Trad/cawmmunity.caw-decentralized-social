"""Invented controls only. Test no partial comparison, cash or holder leakage."""
import copy
import json
import runpy
import sys
import os
import subprocess
import tempfile
import shutil
from unittest.mock import patch
import unittest
from pathlib import Path

here = Path(__file__).resolve().parent
ledger = runpy.run_path(str(here / "second_ledger.py"))
helper = runpy.run_path(str(here / "cross_check.py"))
project = ledger["project"]
comparison = helper["comparison"]


class Checks(unittest.TestCase):
    def test_input_bounds(self):
        for a, b in ((b"{}", b""), (b" " * 4097, b"[]"), (b"{}", b" " * (1 + (8 << 20)))):
            with self.assertRaises(ValueError):
                project(a, b)

    def test_duplicates(self):
        with self.assertRaises(ValueError):
            ledger["decode"](b'{"status":"ok","status":"ok"}')
        with self.assertRaises(ValueError):
            ledger["decode"](b'{"status":NaN}')

    def test_comparison(self):
        raw = ["trial", 10, True, None, ["10"]]
        self.assertNotEqual(comparison(bytes(32), raw), comparison(b"1"*32, raw))
        self.assertNotEqual(comparison(bytes(32), raw), comparison(bytes(32), list(reversed(raw))))
        for nonce in (bytes(31), bytes(33), b""):
            with self.assertRaises(ValueError):
                comparison(nonce, raw)
        with self.assertRaises(ValueError):
            comparison(bytes(32), ["a" * 262144])

    def test_fixed_domain(self):
        with self.assertRaises(ValueError):
            ledger["addr"]("0x" + "1"*64)
        with self.assertRaises(ValueError):
            ledger["words"]("0x" + "1"*64, 2)
        with self.assertRaises(ValueError):
            ledger["unpack"](b'{"result":[],"jsonrpc":"2.0","error":"unavailable"}')
        with self.assertRaises(ValueError):
            ledger["Trial"]([["0x" + "a"*40]]*4)


# Optional checks against the independently built, private Go helper.
# Every byte below comes from synthetic-run.mjs. No outside history is used.
def invented_ids(samples):
    check = helper["compare_ids"]
    original, pool, events = project(*samples[0], with_publications=True)
    posts = original[4]
    count = 0

    def stop(rows=posts, account=pool, raw=events):
        nonlocal count
        try:
            check(rows, account, raw)
        except ValueError:
            count += 1
            return
        raise AssertionError("unexpected identifier agreement")

    def alter(b, i):
        out = bytearray(b)
        out[i] ^= 1
        return bytes(out)

    for sample in samples:
        view, address, entries = project(*sample, with_publications=True)
        check(view[4], address, entries)

    # Change both the ID and all its references. Looking up the changed
    # topic in the Python ledger alone is still internally consistent.
    card, batches = samples[0]
    for i, row in enumerate(posts):
        old = row[2][2:].encode("ascii")
        new = alter(bytes.fromhex(row[2][2:]), 0).hex().encode("ascii")
        changed = batches.replace(old, new)
        view, address, entries = project(card, changed, with_publications=True)
        if view[4][i][2] == row[2] or entries != events:
            raise AssertionError("unchanged fictional substitution")
        stop(view[4], address, entries)
    stop(account=alter(pool, 0))
    stop(raw=events[:-1])
    stop(raw=events + events[:1])
    # Keep claimed topic and token internally aligned, change only the token.
    token, event = events[0]
    other = alter(token, 31)
    rows = copy.deepcopy(posts)
    rows[0][3] = "0x" + other.hex()
    stop(rows=rows, raw=[(other, event)] + events[1:])
    stop(raw=[(token, alter(event, 31))] + events[1:])  # epoch
    text = events[-1][1]
    if not text[96:].startswith(b"A second keeper."):
        raise AssertionError("unexpected synthetic text")
    stop(raw=events[:-1] + [(events[-1][0], alter(text, 96))])
    rows = copy.deepcopy(posts[::-1])
    for i, row in enumerate(rows, 1):
        row[0] = i
    stop(rows=rows, raw=events[::-1])

    # An earlier successful response, a failed exit with the right bytes
    # and an unexpected diagnostic must all stop. No expected ID is sent.
    run = subprocess.run
    seen = []

    def record(*args, **kwargs):
        b = kwargs["input"]
        if any(bytes.fromhex(row[2][2:]) in b for row in posts):
            raise AssertionError("answer entered the request")
        ans = run(*args, **kwargs)
        seen.append(ans.stdout)
        return ans

    with patch.object(subprocess, "run", side_effect=record):
        check(posts, pool, events)
        check(posts, pool, events)
    if len(seen) != 2 or seen[0] == seen[1]:
        raise AssertionError("reused comparison")
    with patch.object(subprocess, "run", return_value=subprocess.CompletedProcess([], 0, seen[0], b"")):
        stop()

    def interrupted(*args, **kwargs):
        ans = run(*args, **kwargs)
        if ans.returncode != 0 or ans.stderr or len(ans.stdout) != 32:
            raise AssertionError("fixture failed")
        return subprocess.CompletedProcess([], code, ans.stdout, diagnostic)

    for code, diagnostic in ((2, b""), (0, b"unexpected")):
        with patch.object(subprocess, "run", side_effect=interrupted):
            stop()
    check(posts, pool, events)
    if count != 14:
        raise AssertionError("missing controls")
    print("Fictional post IDs only. Four linked replacements and ten other controls refused.")


# Exercises input from synthetic-run.mjs only. The shared results must
# change even if the accounts happen to hold equal amounts.
def synthetic():
    def frame(limit):
        size = int.from_bytes(sys.stdin.buffer.read(4), "big")
        if not 0 < size <= limit:
            raise ValueError()
        b = sys.stdin.buffer.read(size)
        if len(b) != size:
            raise ValueError()
        return b

    def require(test):
        if not test:
            raise ValueError()

    material = [[frame(4096), *(frame(8 << 20) for _ in range(3))] for _ in (1, 2)]
    a, b = [(v[0], v[2]) for v in material]
    require(not sys.stdin.buffer.read(1))
    left, right = [project(*v) for v in (a, b)]
    require(left[1] != right[1])
    for x, y in zip(left[1], right[1]):
        require(x[:13] == y[:13])
        require([t[2:] for t in x[14]] == [t[2:] for t in y[14]])
    require(any(p[4] != p[7] for p in left[4]))
    require(any(e[8] and e[8] != e[-1] for e in left[5]))
    require([x[0] for x in left[4]] == [1, 2, 3, 4])
    require([x[0] for x in left[3]] == [21, 24, 28])
    require([x[0] for x in left[1]] == list(ledger["HEIGHTS"]))
    require(left[1][-1][1] == 30)
    # Every scalar participates in the comparison, including owner,
    # recipient at action, last holder, epoch, posting order and pending.
    def positions(x):
        for i, v in enumerate(x):
            if isinstance(v, list):
                yield from positions(v)
            else:
                yield x, i
    expected = comparison(bytes(32), left)
    require(comparison(bytes(32), right) != expected)
    count = 0
    for row, i in positions(left):
        old = row[i]
        row[i] = "changed"
        require(comparison(bytes(32), left) != expected)
        row[i] = old
        count += 1
    require(comparison(bytes(32), left) == expected and count > 200)
    rows = [json.loads(line) for line in a[1].splitlines()]
    def encode(obj):
        return b"".join(json.dumps(r, separators=(",", ":")).encode() + b"\n" for r in obj)
    # Allow ordinary HTTP envelopes and shuffled groups. Transaction order
    # within a group must remain exact.
    expect = [{"jsonrpc": "2.0", "id": n, "result": r} for n, r in enumerate(reversed(rows))]
    require(project(a[0], encode(expect)) == left)
    def rejects(data):
        try:
            project(a[0], data)
        except (KeyError, ValueError, TypeError, IndexError):
            return
        raise ValueError()
    for i in range(len(rows)):
        rejects(encode(rows[:i] + rows[i+1:]))
    rejects(encode(rows + rows[:1]))
    swapped = copy.deepcopy(rows)
    next(r for r in swapped if len(r) > 1).reverse()
    rejects(encode(swapped))
    for event, key in (("PUBLISH", "topics"), ("PAID", "topics"), ("REWARD", "data"),
                       ("ACTION", "data"), ("PUBLISH", "data")):
        edited = copy.deepcopy(rows)
        target = next(log for group in edited for row in group for log in row["logs"]
                      if log["topics"][0] == ledger[event])
        if key == "data":
            target[key] = "0x" + "0"*64 + target[key][66:]
        else:
            target[key][-1] = "0x" + "0"*64
        rejects(encode(edited))
    require(project(*a) == left and project(*b) == right)
    # Compare the two real implementations over the test bytes. Inject
    # faulty *predictions* only in memory here, never in the live reader.
    def package(v):
        return [b""]*3 + [v[0]] + [b""]*3 + v[1:] + [b""]*7
    node = Path(shutil.which("node")).resolve(strict=True)
    checkout = Path(sys.argv[2]).resolve(strict=True)
    def check(prediction=None):
        if prediction is None:
            helper["compare_ledger"](node, checkout, package(material[0]))
            return
        with patch.object(runpy, "run_path", return_value={"project": lambda *_: prediction}):
            try:
                helper["compare_ledger"](node, checkout, package(material[0]))
            except ValueError:
                return
            raise AssertionError("unexpected agreement")
    check()
    # Equal amounts and different final holder. Keep the genuine earlier
    # receipts, names and storage proofs unchanged in the reference result.
    check(right)
    swapped = copy.deepcopy(left)
    swapped[4].reverse()
    check(swapped)
    wrong_payee = copy.deepcopy(left)
    event = next(e for e in wrong_payee[5] if e[8] and e[8] != e[-1])
    event[8] = event[-1]
    check(wrong_payee)
    check()
    if sys.argv[3:] == ["--post-ids"]:
        cwd = Path.cwd()
        with tempfile.TemporaryDirectory(dir="/dev/shm") as directory:
            try:
                os.chdir(directory)
                invented_ids([a, b])
            finally:
                os.chdir(cwd)
    print("Fictional only.", count, "changed scalar comparisons and",
          len(rows) + 7, "receipt changes refused. Three ledger disagreements refused. Both untouched inputs reopened.")


if __name__ == "__main__":
    if len(sys.argv) >= 3 and sys.argv[1] == "--invented" and sys.argv[3:] in ([], ["--post-ids"]):
        synthetic()
    else:
        unittest.main()
