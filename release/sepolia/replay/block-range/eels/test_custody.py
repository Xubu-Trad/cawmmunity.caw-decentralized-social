"""Constructed round. The public vectors contain no retained archive data."""
from copy import deepcopy
from pathlib import Path
import runpy
import unittest

scope = runpy.run_path(str(Path(__file__).with_name("custody_execute.py")))
respond = scope["response"]
check = scope["check_transfer"]
book = scope["book"]


def tag(n):
    return "%064x" % n


def example():
    post = dict(ID=tag(4), Writer="before", Epoch="0", Block=17, Body="a public post")
    sender = dict(tokenId=tag(2), owner="before", Epoch="0", Credit="15", Stake="10",
                  Direct="2", Rewards="1", Pending="3", posts=[post])
    second = dict(tokenId=tag(3), owner="after", Epoch="0", posts=None)
    rows = []
    for i in range(5, 171):
        people = {}
        if i >= 7:
            people["first"] = deepcopy(sender)
            if i < 17:
                people["first"]["posts"] = []
        if i >= 12:
            people["other"] = deepcopy(second)
        moved = []
        if i >= 20:
            moved.append(dict(Block=20, ID=tag(2), From="before", To="after"))
            people["first"].update(owner="after", Epoch="1")
        rows.append(dict(height=i, head=tag(i), names=people, ownership=moved,
                         totalCredit="15", totalStaked="10", escrow="25", walletTokens="20"))
    return rows


class TwoReaders(unittest.TestCase):
    def test_cross_language(self):
        seq = [tag(i) for i in range(1000, 1166)]
        for role, a, b, expected in [
                ("body", 2, 3, "42fd9212200b78fbc09b7f359300a47ab5217887ced50e85e3359ff568d29b73"),
                ("receipts", 3, 2, "4d73d7f9180cacb41267883ec1f4d855fbe4a26a691fff55bcb527938e3c59a4")]:
            def measure(rows):
                return respond(role, tag(1), tag(a), tag(b), tag(4), rows)
            self.assertEqual(measure(seq), expected)
            for i in range(166):
                copy = seq.copy()
                copy[i] = tag(2000 + i)
                self.assertNotEqual(measure(copy), expected)
            for short in [seq[:-1], seq + [tag(1)], ["bad"] + seq[1:]]:
                with self.assertRaises(ValueError):
                    measure(short)
            with self.assertRaises(ValueError):
                respond(role, tag(1), tag(a), tag(b), tag(a), seq)

    def test_transfer(self):
        rows = example()
        check(rows)
        restored = book(rows, None)["accounts"]
        self.assertEqual(len(restored), 2)
        chosen = book(rows, "first")["accounts"]
        self.assertEqual(chosen, restored[:1])
        self.assertEqual([p["height"] for p in chosen[0]["changes"]], [7, 17, 20])
        self.assertEqual(chosen[0]["posts"][0]["Writer"], "before")
        self.assertEqual(chosen[0]["changes"][-1]["account"]["owner"], "after")
        with self.assertRaises(ValueError):
            book(rows, "notheld")
        for field in ["Credit", "Stake", "Direct", "Rewards", "Pending", "Epoch", "owner", "posts"]:
            bad = deepcopy(rows)
            bad[15]["names"]["first"][field] = [] if field == "posts" else "0"
            with self.assertRaises(ValueError):
                check(bad)

    def test_zero_without_handoff(self):
        for field in ["Credit", "Stake", "Direct", "Rewards", "Pending"]:
            rows = example()
            for i in (14, 15):
                rows[i]["names"]["first"][field] = "0"
            with self.assertRaises(ValueError):
                check(rows)


if __name__ == "__main__":
    unittest.main()
