"""Fabricated records only. Run with python3 -I -B test_private_check.py."""
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest

PROGRAM = Path(__file__).resolve().with_name("private_check.py")
reader = runpy.run_path(str(PROGRAM))


def h(raw):
    return sha256(raw).hexdigest()


def line(v):
    return (json.dumps(v, separators=(",", ":")) + "\n").encode()


def token(*items):
    return h(line(list(items))[:-1])


def example(mode="practice", own=0, flaw=""):
    f = {}

    def pin(k, v):
        f[k] = (v + "\n").encode()
        return v

    rev = "8a90899caae23809bcbf53d13bddfd853a092549" if flaw != "revision" else "f"*40
    s = pin("session", token("example"))
    c = pin("card.pin", token("fiction"))
    prefix = "caw/transfer-visit/1"
    ctx = token(prefix, "context", mode, rev, s, c)
    pair = []
    for i, side in enumerate("ab"):
        boot = token("before", i)
        after = token("return", i) if flaw != "reboot" else boot
        totals = [30, [20, 21, 23, 24, 27, 28, 30], 30, 2, 4, 3, 2,
                  [37, 37, 40, 40, 40, 40, 43]]
        if flaw == "slots":
            totals[-1][0] -= 1
        if flaw == "boolean":
            totals[3] = True
        pre = dict(type="private-transfer-before-1", side=side, context=ctx,
                   archive=token("ordinary", i), opening=token("view", i if flaw == "opening" else 0),
                   boot=boot, totals=totals)
        pin("AB"[i]+"0", h(line(pre)))
        commit = token(prefix, "arrived", pre, after)
        arrival = dict(type="private-transfer-arrival-1", pre=pre, after=after,
                       commitment=token("substitute") if flaw == "commitment" else commit)
        pair.append(arrival)
    pin("both.pin", h(f["session"] + f["card.pin"] + f["A0"] + f["B0"]))
    f["ack"] = f["both.pin"]
    f["keep"] = f["AB"[own]+"0"]
    f["before"] = line(pair[own]["pre"])
    f["arrival"] = line(pair[own])
    previous = None

    def put(step, t, **extra):
        nonlocal previous
        row = dict(stage=step, at=1730000000000+t, error=5, previous=previous, **extra)
        if flaw == "extra" and step == "review":
            row["private"] = "sentinel"
        if flaw == "chain" and step == "arm":
            row["previous"] = token("different")
        raw = (json.dumps(row, indent=2) + "\n").encode()
        if flaw == "duplicate" and step == "review":
            raw = raw.replace(b'{\n', b'{\n  "error": 5,\n', 1)
        previous = h(raw)
        f[step+".json"] = raw

    put("lock", 0, run=mode, revision=rev, kind="transfer-edges", context=ctx, pair=pair)
    put("arm", 10 if flaw == "touch" else 20,
        consent="practice" if mode == "practice" or flaw == "consent" else "prior-reopens-observed")
    put("stopped", 40, observation="practice" if mode == "practice" else "builder-and-fallbacks-offline")
    salt = token("salt")
    challenge = token("caw/witness/1", "post-cutoff", previous, salt)
    if flaw == "challenge":
        challenge = token("stale")
    put("issue", 60, salt=salt, challenge=challenge)
    pin("issued.pin", previous)
    answers = [dict(type="private-transfer-after-1", side=p["pre"]["side"],
                    commitment=p["commitment"], challenge=challenge,
                    proof=token("answer", i if flaw == "mismatch" else 0)) for i, p in enumerate(pair)]
    f["answer"] = line(answers[own])
    if flaw == "swapped":
        answers.reverse()
    put("review", 80, reports=answers)
    pin("final.pin", previous)
    return f


class Checks(unittest.TestCase):
    def test_two_local_perspectives(self):
        for mode in ("practice", "observed"):
            for own in range(2):
                self.assertEqual(reader["verify"](example(mode, own)), mode)

    def test_regenerated_chain_and_pins_do_not_override_policy(self):
        for flaw in ("revision", "reboot", "slots", "boolean", "opening", "commitment",
                     "extra", "chain", "duplicate", "touch", "consent", "challenge",
                     "mismatch", "swapped"):
            with self.subTest(flaw=flaw), self.assertRaises(ValueError):
                reader["verify"](example("observed", flaw=flaw))

    def test_every_required_input(self):
        for k in example():
            for change in ("remove", "modify"):
                f = example()
                if change == "remove":
                    del f[k]
                else:
                    f[k] += b" "
                with self.subTest(k=k, change=change), self.assertRaises((ValueError, KeyError)):
                    reader["verify"](f)

    def test_holder_retains_own_evidence(self):
        for k in ("arrival", "answer", "before", "keep"):
            data = example()
            data[k] = example(own=1)[k]
            with self.subTest(k=k), self.assertRaises(ValueError):
                reader["verify"](data)

    def test_reused_mark_is_practice_only(self):
        self.assertEqual(reader["verify"](example(flaw="reboot")), "practice")

    def test_read_only_private_folder_and_silent_rejection(self):
        self.assertEqual(sys.platform, "linux")
        self.assertLessEqual(set(os.listdir("/sys/class/net")), {"lo"})
        with tempfile.TemporaryDirectory() as root:
            d = Path(root)
            log = d/"log"
            log.mkdir(mode=0o700)
            for name, raw in example().items():
                p = (log if name.endswith(".json") else d)/name
                p.write_bytes(raw)
                p.chmod(0o600)

            def cli(code):
                r = subprocess.run([sys.executable, "-I", "-B", str(PROGRAM)],
                                   cwd=d, capture_output=True, timeout=4, check=False)
                self.assertEqual(r.returncode, code)
                self.assertEqual(r.stderr, b"")
                if code == 2:
                    self.assertEqual(r.stdout, b"INCONCLUSIVE. Keep records local. Stop and review privately.\n")
                else:
                    self.assertIn(b"PRACTICE ONLY", r.stdout)

            # A selector, page and archive are deliberately absent.
            cli(0)
            self.assertEqual(len(list(d.rglob("*"))), 18)
            (d/"keep").chmod(0o644)
            cli(2)
            (d/"keep").chmod(0o600)
            (d/"keep").rename(d/"hidden")
            (d/"keep").symlink_to("hidden")
            cli(2)
            (d/"keep").unlink()
            os.link(d/"hidden", d/"keep")
            cli(2)
            (d/"hidden").unlink()
            cli(0)
            (log/"extra").write_bytes(b"sentinel")
            cli(2)
            (log/"extra").unlink()
            (d/"answer").write_bytes(b"sentinel"*3000)
            cli(2)


if __name__ == "__main__":
    unittest.main()
