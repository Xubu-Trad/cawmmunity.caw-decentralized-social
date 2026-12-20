"""Transport controls only. No network, signatures or finality assertions."""
from pathlib import Path
import os
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from handover import digest, layout, restore, unpack, write_zip


class Transport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = {k: b'{}\n' for k in layout()}
        cls.z = write_zip(cls.files)
        cls.pin = digest(cls.z)

    def test_round_trip(self):
        self.assertEqual(unpack(self.z, self.pin), self.files)
        self.assertNotIn("point6/checkpoint/pki/link.json", self.files)
        self.assertNotIn("source.json", self.files)
        self.assertTrue(all(name.endswith(".json") for name in self.files))

    def test_outside_pin(self):
        with self.assertRaises(ValueError):
            unpack(self.z, "0" * 64)

    def test_extras_even_with_new_pin(self):
        for name in ("other.json", "point6/checkpoint/pki/link.json",
                     "source.json", "reader.js", "../unrelated.json"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                z = write_zip({**self.files, name: b"{}\n"})
                unpack(z, digest(z))

    def test_member_substitution(self):
        files = dict(self.files)
        files["../paths.json"] = files.pop("body/block.json")
        z = write_zip(files)
        with self.assertRaises(ValueError):
            unpack(z, digest(z))

    def test_truncation(self):
        for delta in (1, 10, len(self.z)-4):
            z = self.z[:-delta]
            with self.assertRaises(ValueError):
                unpack(z, digest(z))

    def test_does_not_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            target = Path(d) / "new"
            restore(self.z, self.pin, target)
            marker = target / "keep"
            marker.write_bytes(b'original')
            with self.assertRaises(ValueError):
                restore(self.z, self.pin, target)
            self.assertEqual(marker.read_bytes(), b'original')
            self.assertFalse((target / "point6/checkpoint/pki/link.json").exists())

    def test_unsafe_destination(self):
        with tempfile.TemporaryDirectory() as d:
            dest = Path(d) / "link"
            os.symlink(Path(d) / "unrelated", dest)
            with self.assertRaises(ValueError):
                restore(self.z, self.pin, dest)
            self.assertFalse((Path(d) / "unrelated").exists())


if __name__ == "__main__":
    unittest.main()
