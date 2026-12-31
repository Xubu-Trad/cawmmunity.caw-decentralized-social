"""Invented controls only. Test no partial comparison, cash or holder leakage."""
import copy
import json
import runpy
import sys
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
    print("Fictional only.", count, "changed scalar comparisons and",
          len(rows) + 7, "receipt changes refused. Three ledger disagreements refused. Both untouched inputs reopened.")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--invented":
        synthetic()
    else:
        unittest.main()
