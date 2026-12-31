"""Optional offline byte comparison for the fixed 30-block fictional exercise.

The holder's workspace is the current directory. Descriptor 3 is a separate
private directory of retained references, never populated by this program.
Do not use the result in place of the station's proof and state replay.
"""
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import stat
import sys

SCHEMA = "caw/local-funded-edges/1"
ORDINARY = ("chain-id.json", "blocks.ndjson", "receipts.ndjson", "proofs.ndjson", "slots.ndjson")
HEIGHTS = (20, 21, 23, 24, 27, 28, 30)
EARLIER = tuple(f"slots-{height}.ndjson" for height in HEIGHTS[:-1])
PRIOR = ("session", "card.pin", "original.pin", "inventory.pin", "keep", "both.pin")
LATER = ("issued.pin", "final.pin")
LIMIT = 8 << 20
EMPTY_CODE = "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"


def require(ok):
    if not ok:
        raise ValueError()


def metadata(info):
    return info.st_dev, info.st_ino, info.st_size, info.st_ctime_ns, info.st_mtime_ns


def directory(fd):
    info = os.fstat(fd)
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == os.getuid() and not info.st_mode & 0o077)
    return metadata(info)


@contextmanager
def subdir(base, name):
    fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=base)
    try:
        version = directory(fd)
        yield fd
        require(version == directory(fd))
    finally:
        os.close(fd)


def fingerprint(folder, name, maximum, capture=None):
    # No JSON decoding or username selection in a response file. Read bounded
    # chunks and reject replaced, shared or changing objects, including FIFOs.
    def info():
        state = os.stat(name, dir_fd=folder, follow_symlinks=False)
        require(stat.S_ISREG(state.st_mode) and state.st_nlink == 1)
        require(0 < state.st_size <= maximum and state.st_uid == os.getuid())
        require(not state.st_mode & 0o077)
        return metadata(state)

    start = info()
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NOCTTY | os.O_NONBLOCK, dir_fd=folder)
    try:
        require(start == metadata(os.fstat(fd)))
        digest = hashlib.sha256()
        remaining = start[2]
        while remaining:
            chunk = os.read(fd, min(65536, remaining))
            require(chunk)
            if capture is not None:
                capture.extend(chunk)
            digest.update(chunk)
            remaining -= len(chunk)
        require(not os.read(fd, 1) and start == metadata(os.fstat(fd)) == info())
        return start[2], digest.hexdigest()
    finally:
        os.close(fd)


def inventory(folder, files, earlier, packets=None):
    with subdir(folder, "earlier" if earlier else "ordinary") as source:
        # Check the fixed set before opening an archive item.
        with os.scandir(source) as entries:
            found = set()
            for entry in entries:
                require(entry.name in files)
                found.add(entry.name)
        require(found == set(files))
        rows, remaining = [], 32 << 20
        for i, name in enumerate(files):
            limit = min(LIMIT, remaining) if earlier else (LIMIT if i else 64)
            capture = None if packets is None else bytearray()
            length, mark = fingerprint(source, name, limit, capture)
            if packets is not None:
                packets.append(capture)
            if earlier:
                remaining -= length
            rows.append([HEIGHTS[i] if earlier else name, length, mark])
        return rows


def verify(reader, *, replay=None, references=None, late_fd=None):
    # Default is still a streaming byte check. For the optional proof check,
    # keep the exact first read in memory until all comparisons have passed.
    packets = [] if replay is not None else None
    encode, sha, distinct = (reader[k] for k in ("encode", "sha", "distinct"))
    visit, read = reader["visit"], reader["read_at"]

    def digest(*fields):
        return sha(encode(list(fields)))

    # The earlier CLI keeps one references directory. The optional separate
    # check reads the two later receipts from their own directory instead.
    last = 3 if late_fd is None else late_fd

    def retained():
        refs = {k: read(3, k) for k in PRIOR}
        refs.update((k, read(last, k)) for k in LATER)
        for raw in refs.values():
            require(re.fullmatch(b"[0-9a-f]{64}\n", raw))
        return refs

    # Check all reference bytes independently of the candidate. Neither a
    # self-consistent replacement directory nor its internal pins suffice.
    outside, later = directory(3), directory(last)
    if late_fd is not None:
        require(later[:2] != outside[:2])
    refs = retained()
    if references is not None:
        require(refs == references)
    with subdir(None, ".") as home:
        require(directory(home)[:2] not in (outside[:2], later[:2]))
        files = reader["snapshot"]()
        for name in ("original.pin", "inventory.pin"):
            files[name] = read(home, name)
        require(all(files[key] == raw for key, raw in refs.items()))
        mode = reader["verify"](files)

        def sealed(key, limit, fields):
            raw = read(home, key)
            require(len(raw) <= limit and refs[key + ".pin"] == (sha(raw) + "\n").encode())
            item = json.loads(raw.decode("ascii"))
            reader["shape"](item, fields)
            require(raw == encode(item) + b"\n")
            if packets is not None:
                packets.append(raw)
            return item, sha(raw)

        card, outer = sealed("card", 4096, "schema origin roles first last")
        original, initial = sealed("original", 1024, "schema reference backup result")
        supplement, final = sealed("inventory", 4096, "schema scope inventory counts compared")
        distinct(outer, initial, final)
        require(card["schema"] == supplement["schema"] == SCHEMA)
        require(original["schema"] == "caw/local-range-receipt/1")
        origin, roles = card["origin"], card["roles"]
        require(type(origin) is str and re.fullmatch("0x[0-9a-f]{64}", origin))
        require(type(roles) is list and len(roles) == 4)
        for role in roles:
            require(type(role) is list and len(role) == 2)
            for value, size in zip(role, (40, 64)):
                require(type(value) is str and re.fullmatch("0x[0-9a-f]+", value))
                require(len(value) == size + 2 and int(value, 16) != 0)
            require(role[1] != EMPTY_CODE)
        require(len({role[0] for role in roles}) == 4)
        binding = digest("caw/local-storage/1", roles)
        for stop, height in ((card["first"], 20), (card["last"], 30)):
            require(type(stop) is list and len(stop) == 4)
            number, tip, nonce, reference = stop
            require(type(number) is int and number == height)
            distinct(tip, nonce, reference)
            require(reference == digest("caw/local-range/1", nonce, 11155111,
                                        origin, number, "0x" + tip, binding))
        distinct(origin[2:], binding, outer, *card["first"][1:], *card["last"][1:])
        require(card["last"][3] == original["reference"])
        distinct(original["result"], original["backup"], original["reference"])
        require(supplement["scope"] == digest(SCHEMA, "recording", outer, initial, list(HEIGHTS)))
        require(encode(supplement["counts"]) == encode(reader["COVERAGE"][-1]))
        compared = supplement["compared"]
        distinct(compared)
        pre, answer = (json.loads(files[k]) for k in ("before", "answer"))
        ctx = pre["context"]
        require(pre["archive"] == visit("both receipts", ctx, initial, final))
        for nonce, expected in ((visit("before restart", ctx), pre["opening"]),
                                (visit("after stop", ctx, answer["challenge"]), answer["proof"])):
            distinct(nonce, outer, initial, final)
            require(expected == digest(SCHEMA, "private comparison", nonce, compared))

        ordinary = inventory(home, ORDINARY, False, packets)
        require(original["backup"] == digest("caw/held-range/1", ordinary))
        earlier = inventory(home, EARLIER, True, packets)
        require(encode(earlier) == encode(supplement["inventory"]))
        require(ordinary == inventory(home, ORDINARY, False))
        require(earlier == inventory(home, EARLIER, True))
        require(all(value == files[key] for key, value in reader["snapshot"]().items()))
        for name in ("original.pin", "inventory.pin"):
            require(files[name] == read(home, name))
        for name, expected in (("card", outer), ("original", initial), ("inventory", final)):
            require(sha(read(home, name)) == expected)
        require(refs == retained() and outside == directory(3) and later == directory(last))
    if replay is not None:
        expected = [refs[key] for key in ("card.pin", "original.pin", "inventory.pin")]
        replay(tuple(expected + packets))
    return mode


def main():
    try:
        require(sys.platform == "linux" and len(sys.argv) == 1 and sys.flags.isolated)
        require(sys.dont_write_bytecode and set(os.listdir("/sys/class/net")) == {"lo"})
        reader = runpy.run_path(str(Path(__file__).resolve().with_name("private_check.py")))
        mode = verify(reader)
    except (Exception, KeyboardInterrupt):
        print("INCONCLUSIVE. Keep records local. Stop and review privately.")
        return 2
    print("PRACTICE ONLY." if mode == "practice" else "OBSERVATION CLAIM ONLY.",
          "Eleven file digests match retained records. No replay, custody or outage proved.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
