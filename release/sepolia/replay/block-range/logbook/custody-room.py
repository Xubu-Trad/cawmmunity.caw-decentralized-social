"""Run one archive role with a fixed file view on Linux. See custody-room.md.
Trusted local launcher, code checkout, runtime, paths and kernel required.
"""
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
    LOG: ("acquire activity custody-check-book custody-dual custody-first-check custody-first "
          "custody-holder custody-intake custody-inventory custody-paths custody-reference "
          "custody-room custody-round custody-visit custody-witness custody fingerprint individual "
          "ledger private-files receipts recover repair retain rewards storage verify"),
    LOG.parent / "state": "account pieces plan read state trial-rpc trie",
    LOG.parents[1] / "fragments": "store",
    Path("release/sepolia/observer"): "headers transport",
    Path("public"): "bounded-json",
    Path("reference"): "ethereum-state-proof keccak256",
}


def require(ok):
    if not ok:
        raise ValueError("invalid room")


def private_directory(name):
    p = Path(name)
    require(p.is_absolute() and str(p.resolve(strict=True)) == name)
    s = p.lstat()
    require(stat.S_ISDIR(s.st_mode) and stat.S_IMODE(s.st_mode) == 0o700 and s.st_uid == os.geteuid())
    require(len(p.parts) >= 3 and p.parts[1] not in
            {"notes", "reader", "node", "usr", "proc", "lib", "lib64", "dev", "sys", "etc"})
    require(not any(c.isspace() or c == chr(92) for c in name))
    return p


def channel(fd):
    s = os.fstat(fd)
    if stat.S_ISFIFO(s.st_mode):
        return
    require(stat.S_ISREG(s.st_mode) and s.st_uid == os.geteuid() and s.st_nlink == 1
            and not s.st_mode & 0o077 and (not fd or s.st_size == 0))


def launch(role, store, station):
    require(sys.platform == "linux" and role in ("a", "b", "witness"))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    os.umask(0o077)
    channel(0)
    channel(1)
    box = shutil.which("bwrap")
    node = shutil.which("node")
    require(box and node)
    saved = private_directory(station)
    opts = [box, "--unshare-all", "--new-session", "--die-with-parent", "--cap-drop", "ALL",
            "--clearenv", "--setenv", "NODE_DISABLE_COLORS", "1",
            "--proc", "/proc", "--dev", "/dev", "--ro-bind", str(Path(node).resolve()), "/node"]
    # These are system runtime libraries. No home, client config or source tree.
    for lib in ("/lib", "/lib64", "/usr/lib"):
        if Path(lib).is_dir():
            opts.extend(["--ro-bind", lib, lib])
    for directory, names in MODULES.items():
        for stem in names.split():
            path = directory / (stem + ".mjs")
            src = ROOT / path
            require(src.resolve(strict=True) == src and stat.S_ISREG(src.lstat().st_mode))
            opts.extend(["--ro-bind", str(src), "/reader/" + str(path)])
    if role == "witness":
        require(store == "-")
    else:
        files = private_directory(store)
        require(files != saved and saved not in files.parents and files not in saved.parents)
        # The original card binds the absolute archive path. Recreate only that
        # directory at its original spelling. Its former siblings stay absent.
        opts.extend(["--setenv", "CAW_LOCAL_ROOT", store, "--ro-bind", store, store])
    # Preserve both absolute names so temporary path checks keep their meaning.
    opts.extend(["--bind", str(saved), station, "--remount-ro", "/", "--chdir", station,
                 "--", "/node", "/reader/" + str(LOG) + "/custody-room.mjs", role])
    data = sys.stdin.buffer.read(8193)
    require(0 < len(data) <= 8192)
    proc = subprocess.run(opts, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          timeout=900, check=False, close_fds=True, env={"PATH": "/usr/bin:/bin"})
    require(proc.returncode == 0 and 0 < len(proc.stdout) <= (16 << 20))
    sys.stdout.buffer.write(proc.stdout)


if __name__ == "__main__":
    try:
        launch(*sys.argv[1:])
    except (OSError, TypeError, ValueError, subprocess.SubprocessError):
        print("INCOMPLETE. Check the isolated runtime, private folders, request and earlier evidence.",
              file=sys.stderr)
        sys.exit(2)
