"""Small checks requiring no retained trial, network or Geth executable."""
from pathlib import Path
import runpy
import unittest

from ethereum.crypto.hash import keccak256 as keccak
from ethereum_rlp import rlp

scope = runpy.run_path(str(Path(__file__).with_name("independent.py")))
AccountNodes = scope["AccountNodes"]
bonus = scope["bonus"]
mapping = scope["mapping"]
word = scope["word"]
number = scope["number"]


class StatePaths(unittest.TestCase):
    def setUp(self):
        self.addr = b"\x11" * 20
        self.key = keccak(self.addr)
        self.data = rlp.encode((b"\x01", b"", bytes(32), b"\x22" * 32))
        self.leaf = rlp.encode((b"\x20" + self.key, self.data))
        self.end = keccak(self.leaf)

    def test_leaf(self):
        self.assertEqual(AccountNodes(self.leaf).open(self.end, self.addr), self.data)

    def test_hashed_branch_and_extension(self):
        # First nibble extends to a 17-field branch, the second selects the leaf.
        body = rlp.encode((b"\x20" + self.key[1:], self.data))
        row = [b""] * 17
        row[self.key[0] & 15] = keccak(body)
        row[(self.key[0] + 1) & 15] = keccak(b"unrequested sibling")
        branch = rlp.encode(tuple(row))
        prefix = rlp.encode((bytes([0x10 + (self.key[0] >> 4)]), keccak(branch)))
        nodes = AccountNodes(body + prefix + branch)
        self.assertEqual(nodes.open(keccak(prefix), self.addr), self.data)
        self.assertEqual(len(nodes.seen), 3)

    def test_incomplete_path(self):
        for key, addr in ((bytes(32), self.addr), (self.end, bytes(20))):
            with self.assertRaises(ValueError):
                AccountNodes(self.leaf).open(key, addr)

    def test_noncanonical_compact_padding(self):
        bad = rlp.encode((b"\x21" + self.key, self.data))
        with self.assertRaises(ValueError):
            AccountNodes(bad).open(keccak(bad), self.addr)

    def test_duplicate_or_truncated(self):
        for bad in (self.leaf * 2, self.leaf[:-1]):
            with self.assertRaises(ValueError):
                AccountNodes(bad)


class Distribution(unittest.TestCase):
    def setUp(self):
        def node(depth, index):
            return keccak(word(index) + mapping(word(depth), 9))

        self.top = node(1, 0)
        self.carry = word(number(self.top) + 1)
        self.left, self.right = word(91), word(92)
        self.memory = {
            word(10): 1, mapping(self.left, 8): 0, mapping(self.right, 8): 1,
            self.top: 5 | (13 << 128), self.carry: 4,
            node(0, 0): 2 | (3 << 128), node(0, 1): 3 | (4 << 128),
        }

    def test_conservation_and_rounding(self):
        left = bonus(self.memory.__getitem__, self.left, 2)
        right = bonus(self.memory.__getitem__, self.right, 3)
        self.assertEqual((left, right, left + right), (9, 11, 20))

    def test_zero_stake(self):
        self.assertEqual(bonus({}.__getitem__, self.left, 0), 0)

    def test_wrong_weight(self):
        with self.assertRaises(ValueError):
            bonus(self.memory.__getitem__, self.left, 3)

    def test_invalid_tree_or_remainder(self):
        for key, value in [(word(10), 65), (self.carry, 5), (mapping(self.left, 8), 2), (self.top, 0)]:
            values = dict(self.memory)
            values[key] = value
            with self.assertRaises(ValueError):
                bonus(values.__getitem__, self.left, 2)


if __name__ == "__main__":
    unittest.main()
