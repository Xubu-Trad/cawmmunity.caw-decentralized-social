"""Entirely fabricated clock and transcript controls. No observed outage."""
import json
from pathlib import Path
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory
from unittest import TestCase, main, mock

ROOT = Path(__file__).resolve().parent
PY = ROOT / "custody-window.py"
W = runpy.run_path(str(PY))
H = W["sha"]
pack = W["pack"]
rev, context = "b" * 40, "a" * 64
T = 1850123000000


def key(i):
    return H(("dummy-" + str(i)).encode())


def fixtures(split):
    a, b = ("receipts", "body") if split else ("records", "held")
    cards = [dict(type="private-split-arrival-1" if split else "private-arrival-1",
                  context=context, side=side, mode=role, commitment=key(i), temporary=False,
                  files=(3 if not i else 2) if split else (8 if not i else 209))
             for i, (side, role) in enumerate((("a", a), ("b", b)))]
    stamps = []
    for side, card in zip("ab", cards):
        token = W["arrival"](card, side)
        start = T + (0 if side == "a" else 300)
        def sample(stage, prior, ms, uptime):
            return dict(schema="caw/holder-clock/1", side=side, step=stage, card=token, prior=prior,
                        start=ms, end=ms+1, error=50, uptime=uptime)
        x = sample("before", None, start, 90000)
        stamps.extend([x, sample("after", H(pack(x)), start+20000, 10000)])
    rows = []
    def add(stage, **kw):
        now = T + 40000 + len(rows)*1000
        rows.append(dict(stage=stage, at=now, error=80,
                         previous=None if not rows else H(pack(rows[-1])), **kw))
    add("lock", run="observed", revision=rev, kind="split-canonical" if split else "trial-paths",
        context=context, pair=cards)
    add("arm", consent="prior-reopens-observed")
    add("stopped", observation="builder-and-fallbacks-offline")
    salt = key(4)
    challenge = H(json.dumps(["caw/witness/1", "post-cutoff", H(pack(rows[-1])), salt],
                             separators=(",", ":")).encode())
    add("issue", salt=salt, challenge=challenge)
    reports = [dict(type="private-split-report-1" if split else "private-outcome-1",
                    arrival=card.copy(), challenge=challenge, sent=key(7+i), received=key(8-i),
                    result=key(9), totals=[170, 166, 29, 2, 2, 3, 170 if split else 97, 170, 12])
               for i, card in enumerate(cards)]
    add("review", reports=reports)
    return rows, stamps


def pins(rows, stamps):
    return [H(pack(v)) for v in [*stamps, *rows]]


def check(rows, stamps, overrides=None):
    return W["review"](rows, overrides or pins(rows, stamps), stamps, rev, context)


class Window(TestCase):
    def test_js_and_python_read_the_same_fictitious_transcripts(self):
        for split in (True, False):
            rows, stamps = fixtures(split)
            tags = pins(rows, stamps)
            result = check(rows, stamps)
            self.assertTrue(result["strictOrder"])
            self.assertFalse(result["physicalRestartProved"] or result["independentCustody"])
            self.assertFalse(any(pin in str(result) for pin in tags))
            with TemporaryDirectory() as tmp:
                folder = Path(tmp).resolve()
                names = ["a-before","a-after","b-before","b-after",*W["STAGES"]]
                for name, item in zip(names, [*stamps,*rows]):
                    self.assertEqual(W["save"](folder, name+".json", item)["pin"], H(pack(item)))
                got = W["main"](["review",str(folder),rev,context,*tags])
                self.assertEqual(result, got)
                js = subprocess.run(["node", ROOT/"custody-witness.mjs", "audit", folder, tags[-1]],
                                    check=True, capture_output=True, timeout=20)
                other = json.loads(js.stdout)
                self.assertEqual(result["policy"], other["policy"])
                self.assertEqual(result["revision"], other["revision"])
                self.assertTrue(other["reciprocalRepliesMatch"])
                self.assertFalse(other["restartProved"])

    def test_every_private_pin_is_required(self):
        rows, stamps = fixtures(True)
        for idx in range(9):
            altered = pins(rows, stamps)
            altered[idx] = key(30+idx)
            with self.assertRaises(ValueError):
                check(rows, stamps, altered)

    def test_overlap_long_running_process_and_clock_rollback(self):
        rows, stamps = fixtures(False)
        for offset in (0, 2):
            for uptime in (19898, 19899, 20000, 15000000):
                _, s = fixtures(False)
                s[offset+1]["uptime"] = uptime
                with self.assertRaises(ValueError):
                    check(rows, s)
        for key_name, val in (("end", T), ("error", True), ("uptime", -1),
                              ("prior", key(15)), ("step", "before")):
            _, bad = fixtures(False)
            bad[1][key_name] = val
            with self.assertRaises(ValueError):
                check(rows, bad)
        stamps[3].update(start=rows[0]["at"]-130, end=rows[0]["at"]-130)
        with self.assertRaises(ValueError):
            check(rows, stamps)

    def test_resealed_forged_conclusions_cannot_reuse_the_prior_records(self):
        for change in ({"sent":key(300)}, {"received":key(300)}, {"result":key(307)},
                       {"challenge":key(8)}, {"totals":[170,166,29,2,2,3,170,170,13]},
                       {"raw":True}):
            rows, stamps = fixtures(True)
            rows[-1]["reports"][1].update(change)
            with self.assertRaises(ValueError):
                check(rows, stamps)
        rows, stamps = fixtures(False)
        rows[0]["run"] = "practice"
        with self.assertRaises(ValueError):
            check(rows, stamps)
        rows, stamps = fixtures(True)
        rows[0]["pair"][0]["temporary"] = True
        with self.assertRaises(ValueError):
            check(rows, stamps)
        for index in range(1,5):
            rows, stamps = fixtures(False)
            rows[index]["at"] = rows[index-1]["at"]+160
            with self.assertRaises(ValueError):
                check(rows, stamps)

    def test_reading_real_clock_twice_on_one_boot_cannot_pass(self):
        # Mock the private data digest only, never the local boot clock.
        original = W["record"]
        with TemporaryDirectory() as tmp, mock.patch.dict(original.__globals__, reopen=lambda *_: key(20)):
            folder = Path(tmp).resolve()
            first = original("before", "b", folder, "1000", "-")
            with self.assertRaises(ValueError):
                original("after", "b", folder, "1000", first["pin"])
            self.assertFalse((folder/"b-after.json").exists())
            with self.assertRaises(FileExistsError):
                original("before", "b", folder, "1000", "-")

    def test_unsafe_files_and_invalid_reader_inputs(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp).resolve()
            path = folder/"stamp"
            path.write_bytes(b'{"n":0,"n":1}')
            path.chmod(0o600)
            (folder/"link").symlink_to(path)
            for key_name in ("stamp","link"):
                with self.assertRaises(ValueError):
                    W["read"](folder, key_name)
            bad = subprocess.run([sys.executable, "-I", "-B", PY, "before", "b", folder, "80", "-",
                                  "bad", key(32), key(33), rev, key(31), key(40)], timeout=20, capture_output=True)
            self.assertEqual((bad.returncode, bad.stdout), (2,b""))
            self.assertNotIn(str(folder).encode(), bad.stderr)
            self.assertNotIn(key(32).encode(), bad.stderr)
            self.assertFalse((folder/"b-before.json").exists())


if __name__ == "__main__":
    main()
