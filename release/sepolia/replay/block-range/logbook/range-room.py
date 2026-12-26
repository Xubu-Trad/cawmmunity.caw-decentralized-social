"""Recompute one plain-response archive after the source and builder disappear.
Requires Linux with working unprivileged namespaces, a trusted checkout and a
private, empty result directory. A selected spelling enters by stdin only.
"""
import hashlib
import os
from pathlib import Path
import resource
import shutil
import stat
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
LOG = HERE.relative_to(ROOT)
MODULES = {
    LOG: ("activity custody-paths ledger private-files range-reader receipts recover rewards"),
    LOG.parent / "state": "account pieces plan read state trial-rpc trie",
    LOG.parents[1] / "fragments": "store",
    Path("release/sepolia/observer"): "headers transport",
    Path("public"): "bounded-json",
    Path("reference"): "ethereum-state-proof keccak256",
}
PARTS = {"blocks.ndjson", "receipts.ndjson", "proofs.ndjson", "slots.ndjson", "chain-id.json"}


def need(test):
    if not test:
        raise ValueError("local input")


def private(value, directory=False):
    p = Path(value)
    need(p.is_absolute() and str(p.resolve(strict=True)) == value)
    s = p.lstat()
    need(s.st_uid == os.geteuid() and not (s.st_mode & 0o077))
    if directory:
        need(stat.S_ISDIR(s.st_mode) and stat.S_IMODE(s.st_mode) == 0o700)
    else:
        need(stat.S_ISREG(s.st_mode) and s.st_nlink == 1 and 0 < s.st_size <= (8 << 20))
    return p


def check_helper(path, expected, source, out):
    # Holder-built, read-only helper, with its digest held apart from the
    # data supplier. A digest supplied by the archive has no authority.
    binary = Path(path)
    need(binary.is_absolute() and str(binary.resolve(strict=True)) == path)
    s = binary.lstat()
    need(stat.S_ISREG(s.st_mode) and stat.S_IMODE(s.st_mode) in (0o500, 0o700)
         and s.st_uid == os.geteuid() and s.st_nlink == 1 and 0 < s.st_size < (64 << 20))
    need(source not in binary.parents and out not in binary.parents)
    digest = hashlib.sha256(binary.read_bytes()).hexdigest().encode("ascii")
    need(expected.read_bytes() in (digest, digest + b"\n"))
    return binary


def run(mode, height, parent, programs, round_file, outside, archive, receipt, output, *side):
    command = mode
    profile = mode.split("-", 1)[0]
    two = profile in ("two", "legacy")
    parts = PARTS
    if two:
        need(height == "170" or (height == "12" and profile == "two"))
        first = "11" if height == "12" else "97"
        parts = (PARTS - {"slots.ndjson"}) | {"slots-" + p + ".ndjson" for p in (first, height)}
        mode = mode[len(profile) + 1:]
    linked = mode.startswith("linked-")
    if linked:
        mode = mode[7:]
    # Recreate the old receipt only against its separately kept digest.
    # No free-standing five-file issuance option inside the room.
    timed = mode == "time-all"
    if timed:
        command = command[:-len("time-all")] + "all"
        mode = "all"
    restoring = mode == "restore"
    if restoring:
        command = command[:-7] + "seal"
        mode = "seal"
    past = mode == "past-page" and not linked and not two
    if past:
        mode = "page"
    need(len(side) == (7 if past else 3 if linked else 0))
    need(sys.platform == "linux" and (mode in ("check", "all", "one", "page") or (mode == "seal" and (two or linked or restoring))))
    os.umask(0o077)
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    box, node = shutil.which("bwrap"), shutil.which("node")
    need(box and node)
    source, out = private(archive, True), private(output, True)
    need(source != out and out not in source.parents and source not in out.parents)
    need(not any(out.iterdir()) and {item.name for item in source.iterdir()} == parts)
    for item in parts:
        private(str(source / item))
    inputs = [private(p) for p in (parent, programs, round_file, outside)]
    if restoring:
        held_pin = private(receipt)
        need(held_pin not in inputs and source not in held_pin.parents and held_pin.stat().st_size <= 66)
        expected = held_pin.read_bytes()
        if expected.endswith(b"\r\n"):
            expected = expected[:-2]
        elif expected.endswith(b"\n"):
            expected = expected[:-1]
        need(len(expected) == 64 and expected != b"0" * 64 and
             all(c in b"0123456789abcdef" for c in expected))
    elif mode == "seal":
        need(receipt == "-")
    else:
        inputs.append(private(receipt))
    if past:
        need(side[0].isascii() and side[0].isdecimal() and len(side[0]) <= 4)
        inputs.extend(private(p) for p in side[1:])
    need(len(set(inputs)) == len(inputs) and not any(source in i.parents for i in inputs))
    opts = [box, "--unshare-all", "--new-session", "--die-with-parent", "--cap-drop", "ALL",
            "--clearenv", "--proc", "/proc", "--dev", "/dev", "--ro-bind",
            str(Path(node).resolve()), "/node"]
    for lib in ("/lib", "/lib64", "/usr/lib"):
        if Path(lib).is_dir():
            opts.extend(["--ro-bind", lib, lib])
    modules = dict(MODULES)
    reader = "range-reader.mjs"
    if linked:
        body, binary, checksum = side
        body, checksum = private(body), private(checksum)
        need(body != checksum and all(p not in inputs and source not in p.parents for p in (body, checksum)))
        helper = check_helper(binary, checksum, source, out)
        reader = "associated-reader.mjs"
        modules[LOG] += " associated-reader"
        opts.extend(["--ro-bind", str(body), "/bodies.rlp", "--ro-bind", str(helper), "/inspect"])
    if mode == "page":
        reader = "reading.mjs"
        modules[LOG] += " reading reading-model reading-client"
        if not linked:
            modules[LOG] += " associated-reader"
        modules[Path("integration/local-console/registration")] = "threads post-media"
        path = LOG / "reading.css"
        style = ROOT / path
        need(style.resolve(strict=True) == style and stat.S_ISREG(style.lstat().st_mode))
        opts.extend(["--ro-bind", str(style), "/reader/" + str(path)])
    if past:
        reader = "past-page.mjs"
        modules[LOG] += " archive-window past-page watch-core custody-visit"
    if two:
        reader = "two-proof.mjs"
        modules[LOG] += (" acquire custody custody-disk custody-intake custody-reference"
                         " fingerprint individual repair retain storage verify two-proof")
        if not linked and mode != "page":
            modules[LOG] += " associated-reader"
    for directory, names in modules.items():
        for stem in names.split():
            path = directory / (stem + ".mjs")
            src = ROOT / path
            need(src.resolve(strict=True) == src and stat.S_ISREG(src.lstat().st_mode))
            opts.extend(["--ro-bind", str(src), "/reader/" + str(path)])
    refs = []
    for i, path in enumerate(inputs):
        refs.append("/pins/" + str(i))
        opts.extend(["--ro-bind", str(path), refs[-1]])
    opts.extend(["--ro-bind", str(source), "/archive", "--bind", str(out), "/result",
                 "--remount-ro", "/", "--chdir", "/result", "--", "/node",
                 "/reader/" + str(LOG) + "/" + reader,
                 command if two or mode == "page" else mode, height,
                 *refs[:4], "/archive", "/result/receipt" if mode == "seal" else refs[4]])
    request = b""
    if mode in ("one", "page"):
        need(not sys.stdin.isatty())
        request = sys.stdin.buffer.read(67)
        need(0 < len(request) < 67)
    if mode in ("one", "all"):
        opts.append("/result/private.json")
        if timed:
            opts.append("/result/block-times.json")
    elif mode == "page":
        if past:
            opts.extend(["/result/past-only.html", side[0], *refs[5:]])
        else:
            opts.append("/result/private.html")
    proc = subprocess.run(opts, input=request, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          timeout=900, check=False, close_fds=True, env={"PATH": "/usr/bin:/bin"})
    need(proc.returncode == (3 if past else 0) and 0 < len(proc.stdout) <= 4096)
    if restoring:
        record = private(str(out / "receipt"))
        need(record.stat().st_size <= 1024)
        need(hashlib.sha256(record.read_bytes()).hexdigest().encode("ascii") == expected)
    sys.stdout.buffer.write(proc.stdout)
    if past:
        sys.exit(3)


if __name__ == "__main__":
    try:
        run(*sys.argv[1:])
    except (OSError, TypeError, ValueError, subprocess.SubprocessError):
        print("INCOMPLETE. Check isolated runtime, pins, evidence, local request and output directory.", file=sys.stderr)
        sys.exit(2)
