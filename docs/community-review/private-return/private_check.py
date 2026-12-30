"""Optional second reader for one holder's existing transfer-edges records.
No inputs on the command line. Run only on a disconnected, private Linux
test machine. This checks consistency, never identity, origin or custody.
"""
import hashlib
import json
import os
import re
import stat
import sys

REVISION = "8a90899caae23809bcbf53d13bddfd853a092549"
STAGES = ("lock", "arm", "stopped", "issue", "review")
COVERAGE = [30, [20, 21, 23, 24, 27, 28, 30], 30, 2, 4, 3, 2,
            [37, 37, 40, 40, 40, 40, 43]]
FILES = ("session", "card.pin", "A0", "B0", "both.pin", "ack", "keep",
         "before", "arrival", "answer", "issued.pin", "final.pin")


def require(ok):
    if not ok:
        raise ValueError()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode(x, pretty=False):
    opts = dict(indent=2) if pretty else dict(separators=(",", ":"))
    return json.dumps(x, ensure_ascii=False, allow_nan=False, **opts).encode("utf8")


def visit(*parts):
    return sha(encode(["caw/transfer-visit/1", *parts]))


def distinct(*values):
    for v in values:
        require(type(v) is str and re.fullmatch("[a-f0-9]{64}", v) and v != "0"*64)
    require(len(set(values)) == len(values))


def shape(obj, fields):
    require(type(obj) is dict and list(obj) == fields.split())


def verify(files):
    def stamp(key):
        raw = files[key]
        require(len(raw) == 65 and raw.endswith(b"\n"))
        v = raw[:-1].decode("ascii")
        distinct(v)
        return v

    initial = ("session", "card.pin", "A0", "B0")
    session, card, a, b = map(stamp, initial)
    agreed = sha(b"".join(files[k] for k in initial))
    require(agreed == stamp("both.pin") == stamp("ack"))
    rows = []
    last, latest = None, 0
    for stage, extra in zip(STAGES, ("run revision kind context pair", "consent",
                                    "observation", "salt challenge", "reports")):
        raw = files[stage + ".json"]
        row = json.loads(raw.decode("ascii"))
        shape(row, "stage at error previous " + extra)
        require(encode(row, True) + b"\n" == raw)
        require(row["stage"] == stage and row["previous"] == last)
        at, margin = row["at"], row["error"]
        require(type(at) is int and 1_600_000_000_000 <= at < 4_102_444_800_000)
        require(type(margin) is int and 0 < margin <= 86_400_000)
        require(latest < at - margin)
        latest, last = at + margin, sha(raw)
        if stage == "issue":
            require(last == stamp("issued.pin"))
        rows.append(row)
    require(last == stamp("final.pin"))
    lock, arm, stopped, issue, review = rows
    run = lock["run"]
    require(run in ("practice", "observed") and lock["revision"] == REVISION)
    require(lock["kind"] == "transfer-edges")
    context = visit("context", run, REVISION, session, card)
    distinct(session, card, a, b, context)
    require(lock["context"] == context)
    observation = run == "observed"
    require(arm["consent"] == ("prior-reopens-observed" if observation else "practice"))
    require(stopped["observation"] == ("builder-and-fallbacks-offline" if observation else "practice"))
    challenge = issue["challenge"]
    require(challenge == sha(encode(["caw/witness/1", "post-cutoff",
                                    issue["previous"], issue["salt"]])))
    pair, answers = lock["pair"], review["reports"]
    require(type(pair) is list and type(answers) is list and len(pair) == len(answers) == 2)
    boots, commitments = [], []
    keep = stamp("keep")
    require(keep in (a, b))
    for side, before_pin, arrival, answer in zip("ab", (a, b), pair, answers):
        shape(arrival, "type pre after commitment")
        pre = arrival["pre"]
        shape(pre, "type side context archive opening boot totals")
        require(pre["type"] == "private-transfer-before-1" and pre["side"] == side)
        require(pre["context"] == context and encode(pre["totals"]) == encode(COVERAGE))
        distinct(context, pre["archive"], pre["opening"], pre["boot"])
        prior = encode(pre) + b"\n"
        require(sha(prior) == before_pin)
        require(arrival["type"] == "private-transfer-arrival-1")
        distinct(arrival["after"])
        boots.extend((pre["boot"], arrival["after"]))
        commitment = visit("arrived", pre, arrival["after"])
        require(arrival["commitment"] == commitment)
        commitments.append(commitment)
        shape(answer, "type side commitment challenge proof")
        require(answer["type"] == "private-transfer-after-1" and answer["side"] == side)
        require(answer["commitment"] == commitment and answer["challenge"] == challenge)
        distinct(commitment, challenge, answer["proof"], context, pre["opening"])
        if before_pin == keep:
            require(prior == files["before"])
            require(encode(arrival) + b"\n" == files["arrival"])
            require(encode(answer) + b"\n" == files["answer"])
    if observation:
        distinct(*boots)
    distinct(context, issue["previous"], issue["salt"], challenge, *commitments)
    require(pair[0]["pre"]["opening"] == pair[1]["pre"]["opening"])
    require(answers[0]["proof"] == answers[1]["proof"])
    return run


def private(fd, directory=False):
    s = os.fstat(fd)
    require(s.st_uid == os.getuid() and not s.st_mode & 0o077)
    require(stat.S_ISDIR(s.st_mode) if directory else
            stat.S_ISREG(s.st_mode) and s.st_nlink == 1 and 0 < s.st_size <= 16384)
    return s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns


def read_at(directory, name):
    opts = os.O_NOFOLLOW | os.O_NONBLOCK | os.O_RDONLY | os.O_NOCTTY
    fd = os.open(name, opts, dir_fd=directory)
    try:
        before = private(fd)
        raw = os.read(fd, 16385)
        require(len(raw) == before[1] and before == private(fd))
        return raw
    finally:
        os.close(fd)


def snapshot():
    opts = os.O_DIRECTORY | os.O_NOFOLLOW | os.O_RDONLY
    base = os.open(".", opts)
    try:
        private(base, True)
        log = os.open("log", opts, dir_fd=base)
        try:
            private(log, True)
            rows = {stage + ".json" for stage in STAGES}
            require(set(os.listdir(log)) == rows)
            data = {name: read_at(base, name) for name in FILES}
            data.update({name: read_at(log, name) for name in rows})
            return data
        finally:
            os.close(log)
    finally:
        os.close(base)


def main():
    try:
        require(sys.platform == "linux" and len(sys.argv) == 1)
        require(set(os.listdir("/sys/class/net")) <= {"lo"})
        data = snapshot()
        mode = verify(data)
        require(snapshot() == data)
    except (Exception, KeyboardInterrupt):
        print("INCONCLUSIVE. Keep records local. Stop and review privately.")
        return 2
    print("PRACTICE ONLY." if mode == "practice" else "OBSERVATION CLAIM ONLY.",
          "Local records agree. No custody, identity, outage or recovery proved.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
