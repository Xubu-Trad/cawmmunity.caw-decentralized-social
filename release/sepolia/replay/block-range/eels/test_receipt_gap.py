"""Data-only tests for an interrupted archive. No signature or EVM fixture."""
import json
from pathlib import Path
import runpy
import tempfile
import unittest

from ethereum_rlp import rlp
from ethereum_rlp.exceptions import DecodingError

here = Path(__file__).parent
r = runpy.run_path(str(here / "receipt_gap.py"))
sample = runpy.run_path(str(here / "test_ordinary.py"))["sample"]
hx, keccak, empty = r["hx"], r["keccak"], r["empty"]
gap = {"block": 6, "positions": [0, 2], "tailUnknown": False}


def example(first_parent=None):
    # Deliberately incomplete bytes. They test grouping and headers only.
    # A plan has no authority to claim execution even when no body is missing.
    prev = r["engine"]["GENESIS"] if first_parent is None else first_parent
    bodies = {i: (bytes((2, i)),) for i in (1, 2, 3, 4, 7)}
    bodies[6] = (b"\x02\x1a", b"\x02\x2a", b"\x02\x3a")
    frames = []
    for n in range(1, 8):
        fields = list(rlp.decode(sample()[2])[0])
        fields[0], fields[8] = prev, bytes((n,))
        fields[11] = (1900000000+n).to_bytes(4, 'big')
        if n in bodies:
            fields[4], fields[5], fields[10] = r["tx_root"](bodies[n]), bytes(32), b"\x01"
        prev = keccak(rlp.encode(tuple(fields)))
        row = {key: (hex(int.from_bytes(v, 'big')) if i in (7, 8, 9, 10, 11, 15, 17, 18)
                     else hx(v)) for i, (key, v) in enumerate(zip(r["projection"]["fields"], fields, strict=True))}
        frames.append(dict(row, uncles=[], withdrawals=[], transactions=[], hash=hx(prev)))
    return frames, bodies, hx(prev)


class Gaps(unittest.TestCase):
    def test_mixed_groups_without_labels(self):
        frames, groups, tip = example()
        chain = r["timeline"](reversed(frames), 7, tip)
        found, pending = r["place"](chain, 6, [groups[i] for i in (6, 1, 1, 4, 2)])
        self.assertEqual(pending, [3])
        self.assertEqual(found[6], groups[6])
        self.assertNotIn(5, found)

    def test_foreign_reversed_and_late(self):
        frames, groups, tip = example()
        chain = r["timeline"](frames, 7, tip)
        for group in ((b"\x02\xaf",), groups[6][::-1], groups[7], groups[6][1:]):
            with self.assertRaises(ValueError):
                r["place"](chain, 6, [groups[1], group])

    def test_reused_root_is_ambiguous(self):
        frames, _, tip = example()
        chain = r["timeline"](frames, 7, tip)
        chain[2] = chain[1]
        with self.assertRaises(ValueError):
            r["place"](chain, 6, [])

    def test_entire_header_chain_and_external_tip(self):
        frames, _, tip = example()
        for rows, end in ((frames, "0x"+"01"*32), (frames[:6], tip), (frames[1:], tip),
                          (frames + frames[:1], tip),
                          (frames[:-1] + [dict(frames[-1], parentHash=frames[3]["hash"])], tip),
                          ([dict(frames[0], gasUsed="0x01")] + frames[1:], tip)):
            with self.assertRaises(ValueError):
                r["timeline"](rows, 7, end)

    def test_internally_linked_history_with_a_foreign_genesis(self):
        # Even the recomputed matching tip cannot replace this trial's genesis.
        frames, _, tip = example(bytes.fromhex("ff"*32))
        with self.assertRaisesRegex(ValueError, "local genesis"):
            r["timeline"](frames, 7, tip)

    def test_public_tx_labels_do_not_decide(self):
        frames, _, tip = example()
        plain = r["timeline"](frames, 7, tip)
        edited = [dict(f, transactions=["0x"+"00"*32]) for f in frames]
        self.assertEqual(plain, r["timeline"](edited, 7, tip))

    def test_requested_indices_and_unknown_tail(self):
        rows = list(range(5))
        for unknown, want in ((False, [0, 2]), (True, [0, 2, 3, 4])):
            parsed = r["parse_gaps"]([dict(gap, tailUnknown=unknown)], 7)
            self.assertEqual(r["select"](rows, parsed[6]), want)
        with self.assertRaises(ValueError):
            r["select"](rows, ((5,), True))

    def test_no_username_or_party_selector(self):
        for rows in ([], [gap, gap], [dict(gap, block=True)], [dict(gap, block=8)],
                     [dict(gap, account="example")], [dict(gap, tailUnknown=1)],
                     [{"terminalRole": 1}], [{"header": 7}]):
            with self.assertRaises(ValueError):
                r["parse_gaps"](rows, 7)
        for i in ([], [-1], [False], [1.0], [0, 0], [1, 0], [0, 128]):
            with self.assertRaises(ValueError):
                r["parse_gaps"]([dict(gap, positions=i)], 7)

    def test_only_raw_groups_and_successful_envelopes(self):
        row = {"jsonrpc": "2.0", "id": 15, "result": "0x0211"}
        self.assertEqual(r["batch"](row), (b"\x02\x11",))
        self.assertEqual(r["batch"](["0x0211", "0x0212"]), (b"\x02\x11", b"\x02\x12"))
        for item in ("0x01", None, dict(row, error=0), dict(row, id=True), [row],
                     ["0x0200"]*129, [], "0x02"+"ff"*(256*1024)):
            with self.assertRaises(ValueError):
                r["batch"](item)

    def test_private_bytes_and_duplicate_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"one"
            path.write_text('"0x02"\n')
            path.chmod(0o644)
            with self.assertRaises(ValueError):
                list(r["groups"]([path]))
            path.chmod(0o600)
            alias = path.with_name("link")
            alias.symlink_to(path)
            with self.assertRaises(ValueError):
                list(r["groups"]([alias]))
            path.write_bytes(b'{"id":1,"id":2,"jsonrpc":"2.0","result":"0x02"}\n')
            with self.assertRaises(ValueError):
                list(r["groups"]([path]))

    def test_plan_can_never_substitute_for_execution(self):
        frames, groups, tip = example()
        with tempfile.TemporaryDirectory() as folder:
            def write(name, rows):
                path = Path(folder)/name
                path.write_text("".join(json.dumps(x)+"\n" for x in rows))
                path.chmod(0o600)
                return str(path)
            args = [str(here.parents[2]/"funded-build.json"), "7", tip,
                    write("plan", [gap]), write("headers", frames),
                    write("raw", [list(map(hx, group)) for i, group in groups.items() if i <= 6])]
            self.assertEqual(r["run"](["--plan"]+args), b"")
            # The made-up transaction bytes pass only placement, never decoding.
            with self.assertRaises(DecodingError):
                r["run"](["--repair"]+args)


if __name__ == "__main__":
    unittest.main()
