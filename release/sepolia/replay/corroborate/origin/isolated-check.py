"""Offline regression only. No participant inputs, public collection or live clock.

The per-process filter follows the fictional archive test at 47b38ea3e9.
Here Node needs unnamed local pairs for subprocess pipes. Never permit
ordinary sockets to contact a service, even over loopback or local IPC.
"""
import ctypes as C
import errno
import os
from pathlib import Path
import subprocess
import resource
import socket
import sys


def require(value):
    if not value:
        raise RuntimeError("Offline fixture guard unavailable")


def restrict():
    # Linux libseccomp v2 API. Both comparisons below are independent deny
    # rules. Only the kernel's interface query channel remains available.
    class Arg(C.Structure):
        _fields_ = [("arg", C.c_uint), ("op", C.c_int),
                    ("a", C.c_uint64), ("b", C.c_uint64)]

    lib = C.CDLL("libseccomp.so.2")
    ptr, integer, word = C.c_void_p, C.c_int, C.c_uint32
    for name, result, args in (
        ("seccomp_init", ptr, [word]),
        ("seccomp_syscall_resolve_name", integer, [C.c_char_p]),
        ("seccomp_rule_add_array", integer, [ptr, word, integer, C.c_uint, C.POINTER(Arg)]),
        ("seccomp_load", integer, [ptr]),
        ("seccomp_release", None, [ptr]),
    ):
        fn = getattr(lib, name)
        fn.restype, fn.argtypes = result, args
    allow, error, unequal = 0x7fff0000, 0x00050000, 1
    ctx = lib.seccomp_init(allow)
    require(ctx)

    def block(name, comparison=None, reason=errno.EPERM):
        nr = lib.seccomp_syscall_resolve_name(name.encode("ascii"))
        require(nr >= 0)
        arg = C.byref(comparison) if comparison is not None else None
        require(lib.seccomp_rule_add_array(ctx, error | reason, nr, int(arg is not None), arg) == 0)

    try:
        block("socket", Arg(0, unequal, socket.AF_NETLINK, 0))
        block("socket", Arg(2, unequal, socket.NETLINK_ROUTE, 0))
        block("socketpair", Arg(0, unequal, socket.AF_UNIX, 0))
        for name in ("connect", "accept", "accept4", "listen"):
            block(name)
        for name in ("io_uring_setup", "io_uring_enter", "io_uring_register"):
            block(name, reason=errno.ENOSYS)
        require(lib.seccomp_load(ctx) == 0)
    finally:
        lib.seccomp_release(ctx)


def main():
    require(sys.platform == "linux" and os.uname().machine == "x86_64")
    require(len(sys.argv) == 1 and sys.flags.isolated and sys.dont_write_bytecode)
    require(resource.getrlimit(resource.RLIMIT_CORE)[0] == 0)
    require({name for index, name in socket.if_nameindex()} == {"lo"})
    require(os.environ.get("GOPROXY") == "off" and os.environ.get("GOTOOLCHAIN") == "local")
    require(not os.environ.get("NODE_OPTIONS") and not os.environ.get("NODE_PATH"))
    tmp = Path(os.environ["TMPDIR"]).resolve(strict=True)
    require(tmp.is_relative_to("/dev/shm") and tmp.is_dir())
    require(tmp.stat().st_uid == os.getuid() and not tmp.stat().st_mode & 0o077)
    os.umask(0o077)
    if os.environ.pop("CAW_CHECKPOINT_FILTERED", None) is None:
        restrict()
        os.environ["CAW_CHECKPOINT_FILTERED"] = "1"
        os.execv(sys.executable, [sys.executable, "-I", "-B", str(Path(__file__).resolve())])

    # Probe the inherited restriction without supplying any destination.
    for family in (socket.AF_INET, socket.AF_INET6, socket.AF_UNIX):
        try:
            socket.socket(family, socket.SOCK_STREAM).close()
        except OSError as err:
            if err.errno == errno.EPERM:
                continue
        raise RuntimeError("Missing fixture restriction")
    cmd = ["node", "--test", "--test-concurrency=1", "--test-reporter=tap",
           "--test-name-pattern=^(disconnected command|joined private return)",
           "direct-finality.test.mjs"]
    run = subprocess.run(cmd, stdin=subprocess.DEVNULL, cwd=Path(__file__).resolve().parent,
                         timeout=420, capture_output=True, close_fds=True)
    require(run.returncode == 0 and not run.stderr)
    report = run.stdout.splitlines()
    for line in (b"# pass 2", b"# fail 0", b"# cancelled 0", b"# skipped 0", b"# todo 0"):
        require(report.count(line) == 1)
    print("Two fictional checkpoint checks passed with service connections blocked. No custody result.")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("Incomplete disconnected test. No checkpoint or custody confirmed.")
