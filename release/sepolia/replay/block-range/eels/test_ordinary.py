"""Small unprivileged tests. No RPC, wallet or retained local trial needed."""
from copy import deepcopy
import json
from pathlib import Path
import runpy
import tempfile
import unittest

from ethereum.crypto.hash import keccak256 as keccak
from ethereum.merkle_patricia_trie import Trie, root
from ethereum_rlp import rlp
from ethereum_types.numeric import Uint

reader = runpy.run_path(str(Path(__file__).with_name("ordinary.py")))
record = reader["record"]
encode = reader["encode_block"]
nodes = reader["proof_nodes"]
select = reader["first_checked"]
hexbytes = reader["hx"]
missing = reader["Missing"]


def sample():
    h = bytes(32)
    empty = root(Trie(secured=False, default=None))
    uncles = keccak(rlp.encode(()))
    fields = (h, uncles, bytes(20), h, empty, empty, bytes(256), Uint(0), Uint(8), Uint(30000000),
              Uint(0), Uint(1900000008), b"", h, bytes(8), Uint(7), empty, Uint(0), Uint(0), h)
    wanted = keccak(rlp.encode(fields))
    keys = ("parentHash sha3Uncles miner stateRoot transactionsRoot receiptsRoot logsBloom difficulty "
            "number gasLimit gasUsed timestamp extraData mixHash nonce baseFeePerGas withdrawalsRoot "
            "blobGasUsed excessBlobGas parentBeaconBlockRoot").split()
    data = dict(zip(keys, [hexbytes(x) if isinstance(x, bytes) else hex(int(x)) for x in fields], strict=True))
    data.update(hash=hexbytes(wanted), uncles=[], transactions=[], withdrawals=[])
    return data, wanted, rlp.encode((fields, (), (), ()))


class Ordinary(unittest.TestCase):
    def test_rpc_and_unwrapped(self):
        b = {"number": "0x8"}
        self.assertEqual(record(json.dumps(b).encode()), b)
        self.assertEqual(record(json.dumps({"jsonrpc": "2.0", "id": 8, "result": b}).encode()), b)

    def test_reject_misleading_records(self):
        for raw in (b'{"id":1,"id":2}', b'{"number":"0x8","number":"0x9"}',
                    b'{"jsonrpc":"2.0","id":1,"result":{},"error":null}', b'{"jsonrpc":"2.0","result":1}',
                    b'{"number":NaN}', b'{"number":8.0}', b"[]", b" "*(1 << 20)+b"{}"):
            with self.subTest(record=raw[:66]), self.assertRaises(ValueError):
                record(raw)

    def test_parts_unordered_no_symlink(self):
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / "part"
            f.write_bytes(b'{"number":"0x2"}\r\n{"number":"0x1"}\n')
            alias = Path(t) / "alias"
            alias.symlink_to(f)
            self.assertEqual([r["number"] for r in reader["read_parts"]([f])], ["0x2", "0x1"])
            with self.assertRaises(OSError):
                list(reader["read_parts"]([alias]))
            with self.assertRaises(ValueError):
                list(reader["read_parts"]([f]*65))

    def test_untrusted_header(self):
        b, h, raw = sample()
        self.assertEqual(encode(b, 8, h), (raw, bytes(32)))
        for k, bad in (("gasUsed", "0x1"), ("number", "0x08"), ("miner", "0x"),
                       ("requestsHash", "0x"+"00"*32), ("transactions", [None]*129), ("uncles", [1])):
            with self.subTest(field=k), self.assertRaises(ValueError):
                encode({**b, k: bad}, 8, h)
        with self.assertRaises(ValueError):
            encode(b, 8, keccak(h))

    def test_first_gap_or_verified_replacement(self):
        b, h, raw = sample()
        bad = {**b, "stateRoot": hexbytes(keccak(h))}
        check = lambda x: encode(x, 8, h)
        with self.assertRaises(missing) as failure:
            select([bad], check, "block", 8)
        self.assertEqual((failure.exception.kind, failure.exception.position), ("block", 8))
        for values in ([bad, b], [b, bad], [b, b]):
            self.assertEqual(select(values, check, "block", 8)[0], raw)

    def test_account_path_checks_claimed_values(self):
        target = bytes(20)
        storage, code = keccak(b"storage"), keccak(b"program")
        leaf = rlp.encode((Uint(1), Uint(9), storage, code))
        raw = rlp.encode((b"\x20" + keccak(target), leaf))
        p = dict(address=hexbytes(target), nonce="0x1", balance="0x9",
                 storageHash=hexbytes(storage), codeHash=hexbytes(code),
                 accountProof=[hexbytes(raw)], storageProof=[])
        self.assertEqual(nodes(p, target, keccak(raw)), [raw])
        for k, v in (("nonce", "0x0"), ("balance", "0xa"), ("address", hexbytes(bytes([1])*20)),
                     ("accountProof", p["accountProof"]*2), ("storageProof", [1]),
                     ("codeHash", hexbytes(storage)), ("storageHash", hexbytes(code))):
            with self.subTest(field=k), self.assertRaises(ValueError):
                nodes({**p, k: v}, target, keccak(raw))
        with self.assertRaises(ValueError):
            nodes(p, target, code)
        bad = dict(p, accountProof=["0xc181"])
        open_path = lambda x: nodes(x, target, keccak(raw))
        with self.assertRaises(missing):
            select([bad], open_path, "account proof", 1)
        self.assertEqual(select([bad, p], open_path, "account proof", 1), [raw])

    def test_transfer_comparison_rejects_misleading_observations(self):
        verify = runpy.run_path(str(Path(__file__).with_name("check_transfer.py")))["verify"]
        points = (7, 13, 17, 19, 20, 25, 97, 98, 99, 169, 170)
        def row(n):
            account = dict(tokenId="token", owner="a" if n < 20 else "b", Epoch="1" if n < 20 else "2",
                           posts=[{"Writer": "a"}], Credit="3", Stake="1", Rewards="0", Direct="0", Pending="0")
            return dict(height=n, account=account,
                        basis="TERMINAL_ACCOUNT_PATHS" if n == 170 else "DERIVED_BY_REPLAY")
        control = dict(scope="LOCAL_TWO_EXECUTION_READERS", blocksSha256="a", nodesSha256="b",
                       accountViews=[{"height": n, "sha256": str(n)} for n in points])
        report = dict(deepcopy(control), scope="LOCAL_EELS_ORDINARY_ARCHIVE", directProofHeight=170,
                      provedContracts=4, earlierAccountsProved=0, privateHistory=list(map(row, points)))
        self.assertEqual(verify(report, control)["positiveAtTransfer"], ["Credit", "Stake"])
        for change in (dict(owner="a"), dict(tokenId="another"), dict(Epoch="1"), dict(Stake="0"),
                       dict(Credit="2"), dict(Rewards="1"), dict(Direct="1"), dict(Pending="1"),
                       dict(posts=[{"Writer": "b"}])):
            changed = deepcopy(report)
            changed["privateHistory"][4]["account"].update(change)
            with self.assertRaises(ValueError):
                verify(changed, control)
        altered = deepcopy(report)
        altered["accountViews"][2]["sha256"] = "changed"
        with self.assertRaises(ValueError):
            verify(altered, control)
        with self.assertRaises(ValueError):
            verify(dict(report, earlierAccountsProved=4), control)


if __name__ == "__main__":
    unittest.main()
