"""Offline local comparison of a fictional funded history, from separate inputs.

The trusted reader path and mode are the only arguments. Use fd 3 for prior
holder references, fd 4 for the separately kept observation and only in
witness mode fd 5 for later records. No lookup, username or enrolment.
"""
import hashlib
import json
import os
from pathlib import Path
import resource
import runpy
import shutil
import stat
import sys

HERE = Path(__file__).resolve().parent
CARD = ("card.pin",)
SEALS = ("original.pin", "inventory.pin")
META = (("card", 4096), ("original", 1024), ("inventory", 4096))


def require(ok):
    if not ok:
        raise ValueError()


def location(fd):
    obj = os.fstat(fd)
    return obj.st_dev, obj.st_ino


def separate(*handles):
    """Reject the same directory and nesting in either direction."""
    roots = {location(d) for d in handles}
    require(len(roots) == len(handles))
    for d in handles:
        child = os.dup(d)
        try:
            for _ in range(128):
                previous = location(child)
                parent = os.open("..", os.O_PATH | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=child)
                os.close(child)
                child = parent
                current = location(child)
                if current == previous:
                    break
                require(current not in roots)
            else:
                raise ValueError()
        finally:
            os.close(child)


def exact(fd, expected):
    # The archive-only input has no witness log or other later material.
    found = set()
    with os.scandir(fd) as entries:
        for item in entries:
            require(item.name in expected)
            found.add(item.name)
    require(found == set(expected))


def held(fd, expected, read):
    exact(fd, expected)
    return tuple(read(fd, key) for key in expected)


def inputs(home, reader, archive, *, capture):
    read = reader["read_at"]
    separate(home, 3, 4)
    stamp = tuple(archive["directory"](fd) for fd in (home, 3, 4))
    exact(home, ("ordinary", "earlier", "card", "original", "inventory"))
    refs = held(4, CARD, read) + held(3, SEALS, read)
    require(all(len(row) == 65 and row.endswith(b"\n") for row in refs))
    reader["distinct"](*(row[:-1].decode("ascii") for row in refs))
    records = []
    for (key, limit), pin in zip(META, refs):
        row = read(home, key)
        require(len(row) <= limit)
        require(hashlib.sha256(row).hexdigest().encode("ascii") + b"\n" == pin)
        records.append(row)
    witness = json.loads(records[0].decode("ascii"))
    require(witness["first"][0] == 20 and witness["last"][0] == 30)
    packets = [] if capture else None
    raw = archive["inventory"](home, archive["ORDINARY"], False, packets)
    earlier = archive["inventory"](home, archive["EARLIER"], True, packets)
    require(stamp == tuple(archive["directory"](fd) for fd in (home, 3, 4)))
    return (stamp, refs, tuple(records), raw, earlier), packets


def archive_only(home, reader, archive, check):
    baseline, data = inputs(home, reader, archive, capture=True)
    _, pins, records, _, _ = baseline
    frames = pins + records + tuple(data)
    # The immutable proof reader checks the earlier and later stops, receipt
    # order, accounts, historical proofs and transfers before either ledger
    # is compared. The same bytes are supplied to all implementations.
    check(frames)
    repeat, _ = inputs(home, reader, archive, capture=False)
    require(repeat == baseline)


def completed_record(home, reader, archive, check):
    earlier, later = archive["PRIOR"], archive["LATER"]

    def retained():
        separate(home, 3, 4, 5)
        stamp = tuple(archive["directory"](fd) for fd in (home, 3, 4, 5))
        refs = dict(zip(earlier, held(3, earlier, reader["read_at"])))
        require(held(4, CARD, reader["read_at"]) == (refs["card.pin"],))
        refs.update(zip(later, held(5, later, reader["read_at"])))
        return stamp, refs

    before, refs = retained()
    run = archive["verify"](reader, references=refs, replay=check, late_fd=5)
    require(run in ("practice", "observed"))
    require(archive["verify"](reader, references=refs, late_fd=5) == run)
    require(retained() == (before, refs))
    return "PRACTICE RECORD ONLY." if run == "practice" else "OBSERVATION CLAIM ONLY."


def main():
    try:
        require(sys.platform == "linux" and sys.flags.isolated and sys.dont_write_bytecode)
        require(set(os.listdir("/sys/class/net")) == {"lo"})
        require(len(sys.argv) == 3 and sys.argv[2] in ("--archive-only", "--witness-record"))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        # Check all supplied descriptors before opening any other directory.
        slots = (3, 4) if sys.argv[2] == "--archive-only" else (3, 4, 5)
        for fd in slots:
            require(stat.S_ISDIR(os.fstat(fd).st_mode))
        root = Path(sys.argv[1]).resolve(strict=True)
        node = Path(shutil.which("node")).resolve(strict=True)
        require(node.is_file() and not node.is_relative_to(Path.cwd()))
        reader, archive, replay, ledger = [
            runpy.run_path(str(HERE / (name + ".py"))) for name in
            ("private_check", "archive_check", "replay_check", "cross_check")]
        replay["check_source"](root, reader["REVISION"])

        def check(frames):
            replay["verify_history"](node, root, frames)
            ledger["compare_ledger"](node, root, frames, post_ids=True)

        with archive["subdir"](None, ".") as home:
            if sys.argv[2] == "--archive-only":
                archive_only(home, reader, archive, check)
                result = "ARCHIVE ONLY."
            else:
                result = completed_record(home, reader, archive, check)
        replay["check_source"](root, reader["REVISION"])
    except (Exception, KeyboardInterrupt):
        print("INCONCLUSIVE. Keep records local. Stop and review privately.")
        return 2
    print(result, "Proofs, two ledgers and four post IDs agree.",
          "Original save unconfirmed. No origin, custody, witness, outage or finality proved.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
