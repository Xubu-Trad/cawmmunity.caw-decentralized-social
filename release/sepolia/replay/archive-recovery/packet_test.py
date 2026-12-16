"""Offline checks. Supply the private transport and its independently retained digest."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
import packet


class PacketTest(unittest.TestCase):
    def test_digest(self):
        with self.assertRaisesRegex(ValueError, 'different transport'):
            packet.verify(self.data, '0' * 64)

    def test_locked_inputs(self):
        for name in ['control.ssz', 'witness/12333044/external.json', 'periods/' + next(iter(packet.prior.period_list()))]:
            with self.subTest(name=name):
                with self.assertRaisesRegex(ValueError, 'wrong locked data'):
                    packet.check({**self.files, name: b'wrong'})

    def test_missing_block_part(self):
        clean = dict(self.files)
        del clean['blocks/12332195/parent.json']
        with self.assertRaisesRegex(ValueError, 'missing'):
            packet.check(clean)

    def test_failed_sources_are_preserved(self):
        path = 'observations/state/publicnode/observation.json'
        obs = json.loads(self.files[path])
        del obs['results']['before']
        with self.assertRaisesRegex(ValueError, 'plan'):
            packet.check({**self.files, path: json.dumps(obs).encode()})
        with self.assertRaisesRegex(ValueError, 'response'):
            packet.check({**self.files, 'observations/panda/receipts.json': b'[]'})

    def test_only_data(self):
        changed = packet.prior.write_zip({**self.files, 'outcome.json': b'{}'})
        with self.assertRaisesRegex(ValueError, 'unexpected entry|limits'):
            packet.verify(changed, packet.sha(changed))

    def test_new_directory_only(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder).resolve()
            before = list(target.iterdir())
            with self.assertRaisesRegex(ValueError, 'new directory'):
                packet.materialize(self.files, target)
            self.assertEqual(list(target.iterdir()), before)

    def test_core_separates_body_data_from_witnesses_and_receipts(self):
        core = {k: self.files[k] for k in packet.core_schema()}
        self.assertEqual(len(core), 43)
        self.assertTrue(all(k.startswith(("blocks/", "periods/")) for k in core))
        raw = packet.prior.write_zip(core)
        self.assertEqual(packet.verify(raw, packet.sha(raw), "core"), core)
        with self.assertRaises(ValueError):
            packet.verify(raw, packet.sha(raw))
        with self.assertRaises(ValueError):
            packet.verify(self.data, packet.sha(self.data), "core")

    def test_core_requires_full_history(self):
        core = {k: self.files[k] for k in packet.core_schema()}
        del core["periods/base.json"]
        with self.assertRaisesRegex(ValueError, "missing"):
            packet.check(core, "core")

    def test_archive_has_no_operator_outcomes(self):
        items = {k: self.files[k] for k in packet.entries_for("archive")}
        self.assertEqual(len(items), 46)
        self.assertNotIn("control.ssz", items)
        self.assertFalse(any(k.startswith("observations/") for k in items))
        raw = packet.prior.write_zip(items)
        self.assertEqual(packet.verify(raw, packet.sha(raw), "archive"), items)
        for profile in ["core", "operator", "other"]:
            with self.assertRaises(ValueError):
                packet.verify(raw, packet.sha(raw), profile)
        with self.assertRaises(ValueError):
            packet.verify(self.data, packet.sha(self.data), "archive")
        for field in ["supplement.json", "witness/12333044/external.json", "periods/base.json"]:
            with self.assertRaises(ValueError):
                packet.check({k: v for k, v in items.items() if k != field}, "archive")

    def test_batch_cannot_import_proof_or_results(self):
        fields = packet.entries_for("batch")
        self.assertEqual(len(fields), 46)
        self.assertNotIn("supplement.json", fields)
        self.assertNotIn("control.ssz", fields)
        self.assertIn("neighbor.json", fields)
        sample = {k: self.files[k] for k in fields if k != "neighbor.json"}
        with self.assertRaisesRegex(ValueError, "wrong neighbor"):
            packet.check({**sample, "neighbor.json": b"unlocked"}, "batch")
        for extra in ("supplement.json", "proof-0-0.json", "receipts.json", "result.json"):
            with self.assertRaisesRegex(ValueError, "unexpected data"):
                packet.check({**sample, extra: b"untrusted"}, "batch")
        with self.assertRaises(ValueError):
            packet.check(sample, "batch")

    def test_canonical_archive(self):
        self.assertEqual(packet.prior.write_zip(self.files), self.data)
        self.assertIn('supplement.json', self.files)
        self.assertNotIn('SHA256SUMS', self.files)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Use packet_test.py ARCHIVE EXPECTED_SHA256')
    PacketTest.data = packet.read(Path(sys.argv[1]), packet.prior.MAX)
    PacketTest.files = packet.verify(PacketTest.data, sys.argv[2])
    unittest.main(argv=[sys.argv[0]], verbosity=2)
