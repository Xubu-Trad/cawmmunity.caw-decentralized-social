"""Private job and planner checks with public data. No runnable funding bodies."""
from contextlib import chdir
from copy import deepcopy
import json
from pathlib import Path
import runpy
import tempfile
import unittest

here = Path(__file__).resolve().parent
worker = runpy.run_path(str(here / "replay_slots.py"))
example = runpy.run_path(str(here / "test_receipt_gap.py"))["example"]
lock = str(here.parents[2] / "funded-build.json")
encode = worker["encode"]
hx = worker["hx"]
paths = worker["account_paths"]
binding = "0"*64

def packed(rows):
    return b"".join(encode(row)+b"\n" for row in rows)


def write(name, rows):
    Path(name).write_bytes(packed(rows))
    Path(name).chmod(0o600)


class Slots(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = here.parent / "logbook" / "example"

        def read(k):
            return [worker["lib"]["record"](x) for x in (folder/k).read_bytes().splitlines()]

        cls.paths = read("proofs.ndjson")
        cls.binding = json.loads((folder/"pins.json").read_bytes())["binding"]
        frames = read("blocks.ndjson")
        last = max(frames, key=lambda r: int(r["number"], 16))
        cls.root = worker["data"](last["stateRoot"], 32)

    def test_order_independent_paths(self):
        actual = paths(packed(self.paths), self.root, self.binding)
        self.assertEqual(len(actual[0]), 4)
        other = [{"id": n, "jsonrpc": "2.0", "result": row}
                 for n, row in enumerate(reversed(self.paths))]
        self.assertEqual(paths(packed(other), self.root, self.binding), actual)
        self.assertEqual(actual[1], sorted(set(actual[1])))

    def test_no_silent_fallback(self):
        for item in (self.paths[:-1], self.paths+self.paths[:1], self.paths[:3]+[self.paths[1]]):
            with self.assertRaises(ValueError):
                paths(packed(item), self.root, self.binding)
        with self.assertRaises(ValueError):
            paths(packed(self.paths), bytes(32), self.binding)

    def test_wrong_program_binding_stops_before_any_execution(self):
        with self.assertRaisesRegex(ValueError, "foreign programs"):
            paths(packed(self.paths), self.root, "0"*64)

    def test_no_storage_or_provider_labels(self):
        for k, value in [("storageProof", [{}]), ("claimedOwner", "fake"),
                         ("codeHash", hx(bytes(32))), ("nonce", "0x00")]:
            bad = deepcopy(self.paths)
            bad[-1][k] = value
            with self.assertRaises(ValueError):
                paths(packed(bad), self.root, self.binding)

    def test_selective_planning(self):
        frames, groups, tip = example()
        with tempfile.TemporaryDirectory() as folder, chdir(folder):
            write("headers.ndjson", reversed(frames))
            write("part-0.ndjson", [[hx(raw) for raw in groups[i]] for i in (4, 2, 1)])
            args = ["--plan", lock, "5", "7", tip, binding, "part-0.ndjson"]
            self.assertEqual(json.loads(worker["run"](args)), [{"block": 3, "hash": frames[2]["hash"]}])
            write("part-1.ndjson", [hx(groups[3][0])])
            self.assertEqual(worker["run"](args+["part-1.ndjson"]), b"[]")
            with self.assertRaises(FileNotFoundError):
                worker["run"](["--project", *args[1:], "part-1.ndjson"])
            write("accounts.ndjson", self.paths)  # Correct only for another invented chain.
            with self.assertRaises(ValueError):
                worker["run"](["--project", *args[1:], "part-1.ndjson"])

    def test_inconsistent_later_header(self):
        frames, _, tip = example()
        frames[-1]["parentHash"] = frames[-2]["parentHash"]
        with tempfile.TemporaryDirectory() as folder, chdir(folder):
            write("headers.ndjson", frames)
            with self.assertRaises(ValueError):
                worker["run"](["--plan", lock, "5", "7", tip, binding])

    def test_out_of_range_body(self):
        frames, groups, tip = example()
        with tempfile.TemporaryDirectory() as folder, chdir(folder):
            write("headers.ndjson", frames)
            write("part-0.ndjson", [hx(groups[7][0])])
            with self.assertRaisesRegex(ValueError, "outside prefix"):
                worker["run"](["--plan", lock, "5", "7", tip, binding, "part-0.ndjson"])

    def test_bad_schedule_and_program_lock(self):
        for p, n in [("4", "7"), ("6", "5"), ("+5", "7"), ("5", "4097"), ("06", "6")]:
            with self.assertRaises(ValueError):
                worker["run"](["--plan", lock, p, n, hx(bytes(32)), binding])
        with self.assertRaisesRegex(ValueError, "source lock"):
            worker["run"](["--plan", str(here/"replay_slots.py"), "5", "7", hx(bytes(32)), binding])


if __name__ == "__main__":
    unittest.main()
