"""Optional Linux custody rehearsal record. No network, account data or boot identifiers.

This is a consistency check of privately witnessed records, never an authority
for any account. The verifier needs commitments from *before* each next step.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import time

STAGES = ("lock", "arm", "stopped", "issue", "review")
MAX = 16384


def need(value):
    if not value:
        raise ValueError("incomplete evidence")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def pin(value):
    return isinstance(value, str) and re.fullmatch("[0-9a-f]{64}", value) and value != "0" * 64


def distinct(*values):
    need(all(map(pin, values)) and len(set(values)) == len(values))


def limited(value, low, high):
    need(type(value) is int and low <= value <= high)
    return value


def timestamp(value):
    return limited(value, 1600000000000, 4102444799999)


def error(value):
    return limited(value, 1, 86400000)


def shape(value, names):
    need(type(value) is dict and set(value) == set(names.split()))


def pack(value):
    return (json.dumps(value, indent=2, ensure_ascii=True, allow_nan=False) + "\n").encode("ascii")


def no_duplicates(entries):
    result = {}
    for key, value in entries:
        need(key not in result)
        result[key] = value
    return result


def number_refused(_):
    raise ValueError("integers only")


def read(folder, basename, expected=None):
    # Private directory, ordinary files only. Never open a pipe or a link.
    name = folder / basename
    s = name.lstat()
    need(stat.S_ISREG(s.st_mode) and not s.st_mode & 0o077 and s.st_nlink == 1)
    need(s.st_uid == os.getuid() and 0 < s.st_size <= MAX)
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        need(os.path.samestat(os.fstat(fd), s))
        data = os.read(fd, MAX + 1)
        need(len(data) == s.st_size and not os.read(fd, 1))
    finally:
        os.close(fd)
    if expected is not None:
        need(pin(expected) and sha(data) == expected)
    item = json.loads(data.decode("ascii"), object_pairs_hook=no_duplicates,
                      parse_float=number_refused, parse_constant=number_refused)
    if expected is not None:
        need(pack(item) == data)
    return item


def directory(arg):
    path = Path(arg)
    need(path.is_absolute() and path.resolve(strict=True) == path and str(path) == str(arg))
    s = path.lstat()
    need(stat.S_ISDIR(s.st_mode) and s.st_uid == os.getuid() and not s.st_mode & 0o077)
    return path


def save(folder, basename, row):
    data = pack(row)
    p = folder / basename
    need(len(data) <= MAX)
    fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    try:
        need(os.write(fd, data) == len(data))
        os.fsync(fd)
    finally:
        os.close(fd)
    fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
    result = sha(data)
    need(read(folder, basename, result) == row)
    return {"privateOutput": True, "record": basename, "pin": result,
            "independentCustody": False, "physicalRestartProved": False}


def arrival(card, side):
    shape(card, "type context side mode commitment temporary files")
    need(card["side"] == side and side in ("a", "b"))
    distinct(card["context"], card["commitment"])
    need(card["temporary"] is False)
    count = limited(card["files"], 1, 209)
    if card["type"] == "private-split-arrival-1":
        need((card["mode"], count) == (("receipts", 3) if side == "a" else ("body", 2)))
    else:
        need(card["type"] == "private-arrival-1")
        need((card["mode"], count) in (("held", 209), ("held", 33), ("records", 8)))
    # Hash only the public shape of the private arrival, in a fixed order.
    return sha(json.dumps(card, sort_keys=True, separators=(",", ":")).encode("ascii"))


def local_reading():
    need(sys.platform == "linux")
    start = time.time_ns() // 1000000
    uptime = time.clock_gettime_ns(time.CLOCK_BOOTTIME) // 1000000
    end = time.time_ns() // 1000000
    need(start <= end <= start + 100)
    # Earliest possible start of this kernel, subject to UTC/uptime bounds.
    return start, end, uptime


def validate_measurement(row, side, step, card_pin, predecessor):
    shape(row, "schema side step card prior start end error uptime")
    need(row["schema"] == "caw/holder-clock/1" and row["side"] == side)
    need(row["step"] == step and row["card"] == card_pin and row["prior"] == predecessor)
    lower = timestamp(row["start"])
    upper = timestamp(row["end"])
    need(lower <= upper <= lower + 100)
    e = error(row["error"])
    up = limited(row["uptime"], 0, lower)
    return lower - e, upper + e, lower - e - up - 1


def boundary(first, second, side, card_pin, pin0):
    distinct(card_pin, pin0)
    _, before_end, _ = validate_measurement(first, side, "before", card_pin, None)
    _, after_end, boot_floor = validate_measurement(second, side, "after", card_pin, pin0)
    need(boot_floor > before_end)
    return before_end, after_end


def reopen(side, args):
    # Never accept a cached arrival as the result of rereading an archive.
    # Run the fixed read-only CLI, with no shell, code from the archive or
    # NODE_OPTIONS. Never expose any captured output on a failure.
    here = Path(__file__).resolve().parent
    if len(args) == 11 and args[0] in ("example-paths", "trial-paths", "trial-legacy-zero"):
        command = [here / "custody-holder.mjs", "attend", side, *args]
    else:
        need(len(args) == 6)
        role = "receipts" if side == "a" else "body"
        command = [here.parent / "eels" / "custody-readers.mjs", role, "reopen",
                   args[0], "canonical", *args[1:]]
    env = {k: os.environ[k] for k in ("PATH", "CAW_EELS_PYTHON", "CAW_EELS_SOURCE")
           if k in os.environ}
    result = subprocess.run(["node", *command], input=b"", capture_output=True,
                            timeout=420, check=False, env=env)
    need(result.returncode == 0 and not result.stderr and len(result.stdout) <= MAX)
    data = json.loads(result.stdout.decode("ascii"), object_pairs_hook=no_duplicates,
                      parse_float=number_refused, parse_constant=number_refused)
    return arrival(data, side)


def record(step, side, folder, err, prior, *inputs):
    need(step in ("before", "after") and side in ("a", "b"))
    need(re.fullmatch("[1-9][0-9]{0,7}", err))
    card = reopen(side, inputs)
    before_name = side + "-before.json"
    if step == "before":
        need(prior == "-" and not (folder / (side + "-after.json")).exists())
        prior = None
    else:
        need(pin(prior))
        old = read(folder, before_name, prior)
    begin, end, up = local_reading()
    row = dict(schema="caw/holder-clock/1", side=side, step=step, card=card, prior=prior,
               start=begin, end=end, error=error(int(err)), uptime=up)
    validate_measurement(row, side, step, card, prior)
    if step == "after":
        boundary(old, row, side, card, prior)
    return save(folder, side + "-" + step + ".json", row)


def review(rows, pins, stamps, revision, expected):
    # Check the witness transcription independently of the JS reader.
    # Each supplied digest must come from the handoff at that stage.
    need(re.fullmatch("[0-9a-f]{40}", revision) and revision != "0"*40)
    need(len(rows) == 5 and len(stamps) == 4 and len(pins) == 9)
    distinct(*pins, expected)
    lower, upper = [], []
    for i, item in enumerate([*stamps, *rows]):
        need(sha(pack(item)) == pins[i])
    keys = ["run revision kind context pair", "consent", "observation", "salt challenge", "reports"]
    for i, row in enumerate(rows):
        shape(row, "stage at error previous " + keys[i])
        need(row["stage"] == STAGES[i] and row["previous"] == (pins[3 + i] if i else None))
        t, e = timestamp(row["at"]), error(row["error"])
        lower.append(t - e)
        upper.append(t + e)
        if i:
            need(lower[i] > upper[i - 1])
    held, armed, stopped, issued, done = rows
    need(held["revision"] == revision and held["context"] == expected)
    practice = held["run"] == "practice"
    sample = held["kind"] == "example-paths"
    if practice:
        need(sample or held["kind"] == "trial-legacy-zero")
    else:
        need(held["run"] == "observed" and held["kind"] in ("trial-paths", "split-canonical"))
    split = held["kind"] == "split-canonical"
    need(armed["consent"] == ("practice" if practice else "prior-reopens-observed"))
    need(stopped["observation"] == ("practice" if practice else "builder-and-fallbacks-offline"))
    salt, challenge = issued["salt"], issued["challenge"]
    distinct(salt, challenge, expected, *pins)
    message = ["caw/witness/1", "post-cutoff", issued["previous"], salt]
    need(challenge == sha(json.dumps(message, separators=(",", ":")).encode("ascii")))
    pair, reports = held["pair"], done["reports"]
    need(type(pair) is list and type(reports) is list and len(pair) == len(reports) == 2)
    for i, (side, card, outcome) in enumerate(zip(("a", "b"), pair, reports)):
        key = arrival(card, side)
        need(card["context"] == expected and (card["type"] == "private-split-arrival-1") == split)
        _, last = boundary(stamps[2*i], stamps[2*i + 1], side, key, pins[2*i])
        need(last < lower[0])
        shape(outcome, "type arrival challenge sent received result totals")
        need(outcome["type"] == ("private-split-report-1" if split else "private-outcome-1"))
        need(pack(outcome["arrival"]) == pack(card) and outcome["challenge"] == challenge)
        totals = outcome["totals"]
        need(type(totals) is list and len(totals) == 9 and all(type(t) is int for t in totals))
        if not split:
            need(card["files"] == (8 if card["mode"] == "records" else (33 if sample else 209)))
        counts = [12, 8, 17, 1, 2, 2, 11, 12] if sample else [170, 166, 29, 2, 2, 3, 170 if split else 97, 170]
        need(totals[:8] == counts)
        limited(totals[-1], 2, counts[1])
    a, b = reports
    distinct(pair[0]["commitment"], pair[1]["commitment"], expected, challenge,
             a["sent"], a["received"], a["result"], salt, *pins)
    need(a["sent"] == b["received"] and a["received"] == b["sent"])
    need(a["result"] == b["result"] and a["totals"] == b["totals"])
    return dict(scope="PRIVATE_TIMELINE_CONSISTENCY_ONLY", revision=revision, policy=held["kind"],
                practice=practice, holderIntervalsChecked=2, stagePinsCompared=5, strictOrder=True, matchingReports=True,
                physicalRestartProved=False, independentCustody=False, clocksAuthenticated=False,
                actualOutageProved=False, recoveryReplayedByReviewer=False, signingEnabled=False)


def main(argv):
    action, *args = argv
    if action == "review":
        place, rev, context, *pins = args
        folder = directory(place)
        need(len(pins) == 9)
        labels = ["a-before", "a-after", "b-before", "b-after", *STAGES]
        files = [read(folder, label + ".json", pin_value)
                 for label, pin_value in zip(labels, pins)]
        return review(files[4:], pins, files[:4], rev, context)
    need(action in ("before", "after") and not sys.stdout.isatty())
    side, place, *rest = args
    return record(action, side, directory(place), *rest)


if __name__ == "__main__":
    try:
        print(json.dumps(main(sys.argv[1:]), indent=2))
    except (OSError, ValueError, TypeError, IndexError, KeyError, RecursionError,
            OverflowError, subprocess.SubprocessError, AttributeError):
        print("INCOMPLETE. Check the offline reader, private pins, boot interval, clocks and stage order.",
              file=sys.stderr)
        sys.exit(2)
