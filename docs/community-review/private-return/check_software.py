"""Optional Linux source check for the fictional 47b38ea3 examples.

Run from a trusted clean software copy with python3 -I -B check_software.py
and pass only the frozen *source* directory on descriptor 3. Never point the
command at private inputs. It needs no archive, pins, notes or witness log.
"""
import hashlib
import json
import os
from pathlib import Path
import stat
import sys

FROZEN = "8a90899caae23809bcbf53d13bddfd853a092549"
# Source and test bytes at 47b38ea3e9d303ff54e6335db6e792ad64be4bb0.
REVIEW = {
    "archive_check.py": "28868a671fea586990d657e9213371eb4e8f3b08dd635614c89d50dd9026a328",
    "archive_interop.mjs": "f09dcecb72802576ce9227ee3791ff90951280bbb65a42da36e60f029cefbdb7",
    "check_separate.py": "e120e53bd4f9219be0d1cf61678c3adffa775758cf701e4354a2217d2bef42e9",
    "cross_check.py": "3dd4ab9417ec29f5a9fa90a3a206df1d5943ce3ae97bedcb420b7742acf76315",
    "fixture_guard.py": "3eed7a6c280ce674e83d40eb7c5d81989bb1a28ce9999340e4c7183b19eb264a",
    "interop.mjs": "71415c02542ab211af3f2592940751c86e405438e8e94cbd59ca36ba304d6be2",
    "ledger_projection.mjs": "f80e648f95e3fe56f1750275b610e4ed0508384048b134b4e4480a2ed587b492",
    "postid/go.mod": "bd8fabe3a8e697abf33a15742ef1cc79823e2a031d37f7b382e62735258f65fc",
    "postid/go.sum": "468787a4fd26edcbd07add3e4026de64add88aba9ec16ac2ec476c52f3fd688a",
    "postid/main.go": "3443dc861f31a02930973cece62ca66d0e600b0af10caed0d9d80dfb7f49107d",
    "postid/main_test.go": "085086428b6ccc18432249a19679111468fbb806f917c39450684046f657bf70",
    "privacy-results.json": "2cc607082b0b22ce50b081afd0a0424be373cc09fb76a2107d3493cee2df9fec",
    "private_check.py": "f1863d032a085c4a14b8db662d2ac6e4d5b435d5e7516869f1f6c7b6e76c8231",
    "private_counts.mjs": "b302d63fc4e337646dce91c26accdd3421be477f040befe1f11af3c926249672",
    "reader-files.json": "b224945fed95509db9018ade86bc46f3efca1dc27198a7bb382f62980838ab40",
    "replay-bytes.mjs": "a6bf91ec463380ccda56eb31bf8922fceb6b4a1a62e6b90d4b33f5288fb7010d",
    "replay-example.mjs": "9bf422ac05a0d50a0681a09e49f54cc7aef2fb178586cd55e1353fc20b76c77d",
    "replay_check.py": "14c66d3e73e9eaae05b3ba33078c486c426b0fbc86d6064534c1abd1964e70d4",
    "replay_interop.mjs": "057be462d3779a78d67b664496be494f4c357ad6e8e96c952235dd78d850157f",
    "second_ledger.py": "7131dae87845dde84890bf1c3d772fb5c224289352c166aecff5350fba897f7b",
    "separate_example.mjs": "811de1fc2dd4b4c819369c50f7f2caf1abe4edc6c72a788beea2be0d1b8dd771",
    "synthetic-run.mjs": "397f47e83abbef084ff6b883a7f1fdd518a169ffbc77cb4ba02c072b667c09ef",
    "test_private_check.py": "1f5142a77c0265569668e3397e498b3aeb4c36df4ac7292789d3d43c61828283",
    "test_second_ledger.py": "12faaa7da51621da23cfb543421813b46d6bd6806ec0d786596cb7c222d368b1"
}
DIR = os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC


def need(ok):
    if not ok:
        raise ValueError()


def identity(s):
    return (s.st_dev, s.st_ino, s.st_nlink, s.st_mode, s.st_size, s.st_ctime_ns, s.st_mtime_ns)


def checked(root, name, wanted):
    # All names come from this module or the previously verified reader manifest.
    parts = name.split("/")
    need(all(p and p not in (".", "..") for p in parts))
    folder = os.dup(root)
    try:
        for component in parts[:-1]:
            child = os.open(component, DIR, dir_fd=folder)
            os.close(folder)
            folder = child
        prior = os.stat(parts[-1], dir_fd=folder, follow_symlinks=False)
        need(stat.S_ISREG(prior.st_mode) and 0 < prior.st_size <= 8 * 1024 * 1024)
        fd = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC, dir_fd=folder)
        with os.fdopen(fd, "rb") as stream:
            need(identity(prior) == identity(os.fstat(fd)))
            data = stream.read(prior.st_size + 1)
            need(len(data) == prior.st_size and identity(prior) == identity(os.fstat(fd)))
        need(identity(prior) == identity(os.stat(parts[-1], dir_fd=folder, follow_symlinks=False)))
        need(hashlib.sha256(data).hexdigest() == wanted)
        return data
    finally:
        os.close(folder)


def check_tools(root):
    build = os.open("postid", DIR, dir_fd=root)
    try:
        # Go would otherwise compile extra sources when building the directory.
        allowed = {k.split("/")[1] for k in REVIEW if k.startswith("postid/")}
        need(set(os.listdir(build)) <= allowed | {".gitignore"})
    finally:
        os.close(build)
    pins = None
    for name, digest in REVIEW.items():
        data = checked(root, name, digest)
        if name == "reader-files.json":
            pins = json.loads(data)
    need(pins["revision"] == FROZEN and len(pins["sha256"]) == 26)
    return pins["sha256"]


def main():
    try:
        need(sys.platform == "linux" and sys.flags.isolated and sys.dont_write_bytecode)
        need(len(sys.argv) == 1 and stat.S_ISDIR(os.fstat(3).st_mode))
    except (Exception, KeyboardInterrupt):
        print("STOP. Use isolated Python and pass only the frozen source directory on descriptor 3.")
        return 2
    try:
        review = os.open(Path(__file__).resolve(strict=True).parent, DIR)
        try:
            pins = check_tools(review)
        finally:
            os.close(review)
    except (Exception, KeyboardInterrupt):
        print("STOP. Check the 47b38ea3 software copy before building. Keep existing records untouched.")
        return 2
    try:
        for name, digest in pins.items():
            checked(3, name, digest)
    except (Exception, KeyboardInterrupt):
        print("STOP. Check the 8a90899c reader sources. Keep existing records untouched.")
        return 2
    print("Source bytes agree. No archive read. No recovery, custody or origin verified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
