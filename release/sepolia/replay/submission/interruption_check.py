"""Repeat the archived outcomes in EELS before reading the local delivery report."""
import hashlib
import json
import os
from pathlib import Path
import stat
import sys

from pipe_check import pairs
from wallet_observe import rebuild, check

PIN = "8204f7a94d4202803de5c0ae62161cfe7a5c707c0bd23f303fe4d1d0ec7f3d8b"


def expected(archive):
    raw = Path(__file__).with_name("wallet-pipes.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != PIN:
        raise ValueError("unreviewed packet list")
    reviews = json.loads(raw, object_pairs_hook=pairs)
    cases = rebuild(archive)["Trials"]
    if len(cases) != 56 or len(reviews) != 14:
        raise ValueError("all four positions for every post required")
    results = []
    for i, q in enumerate(reviews):
        samples = cases[i * 4:i * 4 + 4]
        for t, at in zip(samples, (q["at"], q["end"] - 1, q["end"], q["end"] + 1)):
            if (t["Attempt"], t["Index"], t["At"]) != (q["tx"], q["index"], at):
                raise ValueError("wrong envelope or inclusion time")
        for first in ("node", "go"):
            for name, forwarded, position in (("no-arrival", 0, None), ("direct", 0, 1),
                                               ("other-first", 2, 1), ("at-deadline", 1, 2),
                                               ("late", 1, 3), ("too-late-to-start", 0, None)):
                trial = None if position is None else samples[position]
                results.append(dict(Index=q["index"], First=first, Case=name, Review=q["review"],
                                    Forwarded=forwarded, Trial=trial))
    return results


def main(archive, report):
    want = expected(archive)
    with os.fdopen(os.open(report, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as f:
        st = os.fstat(f.fileno())
        if not stat.S_ISREG(st.st_mode) or not 0 < st.st_size <= 262144:
            raise ValueError("bounded regular report")
        data = f.read(262145)
    rows = [line[10:] for line in data.split(b"\n") if line.startswith(b"INTERRUPT ")]
    if len(data) != st.st_size or len(rows) != 1 or len(want) != 168:
        raise ValueError("one complete comparison")
    got = json.loads(rows[0], object_pairs_hook=pairs)
    check(want, got)
    print("Matched 168 ordered rows. EELS checked 112 inclusions. 56 rows required no receipt field value.")


if __name__ == "__main__":
    main(*sys.argv[1:])
