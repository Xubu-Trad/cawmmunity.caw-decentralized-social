"""Offline proof transport controls. Uses fictional, deliberately unverified data."""
from pathlib import Path
import tempfile
import unittest
import proof_packet as pk

HEIGHT = "12332195"
PROOF = "proof-37-0.json"
KEY = HEIGHT + "/" + PROOF


def test_zip(records):
    return pk.prior.write_zip(records)


class ProofTransport(unittest.TestCase):
    def test_sparse_data_has_no_semantic_credit(self):
        raw = test_zip({KEY: b"{}"})
        with tempfile.TemporaryDirectory() as td:
            new = Path(td).resolve() / "recovered"
            block, counts = pk.receive(raw, pk.prior.digest(raw), new)
            self.assertEqual((block, counts), (HEIGHT, {"proof": 1}))
            self.assertEqual((new / KEY).read_bytes(), b"{}")
            with self.assertRaisesRegex(ValueError, "new directory"):
                pk.receive(raw, pk.prior.digest(raw), new)

    def test_omits_unrelated_files(self):
        with tempfile.TemporaryDirectory() as td:
            folder = Path(td).resolve()
            (folder / PROOF).write_bytes(b"{}")
            for name in ("origin.json", "header.json", "control.ssz", "report.json"):
                (folder / name).write_text("not a proof")
            self.assertEqual(pk.collect(HEIGHT, folder), {KEY: b"{}"})

    def test_rejects_mixed_blocks_and_wrong_categories(self):
        for name in ["12333044/" + PROOF, HEIGHT + "/receipt-3.json", "intent.json"]:
            raw = test_zip({KEY: b"{}", name: b"{}"})
            with self.assertRaises(ValueError):
                pk.verify(raw, pk.prior.digest(raw))

    def test_unexpected_digest_and_noncanonical_suffix(self):
        raw = test_zip({KEY: b"{}"})
        with self.assertRaisesRegex(ValueError, "packet digest"):
            pk.verify(raw, "0" * 64)
        changed = raw + b"extra"
        with self.assertRaisesRegex(ValueError, "canonical packet"):
            pk.verify(changed, pk.prior.digest(changed))

    def test_supplement_count_is_bounded(self):
        raw = test_zip({HEIGHT + f"/sibling-0x{i:064x}.json": b"{}" for i in range(4)})
        with self.assertRaisesRegex(ValueError, "category count"):
            pk.verify(raw, pk.prior.digest(raw))


if __name__ == "__main__":
    unittest.main(verbosity=2)
