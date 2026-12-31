"""Restrict only the disposable privacy examples. Never use on private inputs."""
import ctypes as C
import errno
import os
from pathlib import Path
import runpy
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
        for name in ("connect", "accept", "accept4", "listen", "socketpair"):
            block(name)
        for name in ("io_uring_setup", "io_uring_enter", "io_uring_register"):
            block(name, reason=errno.ENOSYS)
        require(lib.seccomp_load(ctx) == 0)
    finally:
        lib.seccomp_release(ctx)


def main():
    require(sys.platform == "linux" and os.uname().machine == "x86_64")
    require(sys.flags.isolated and sys.dont_write_bytecode)
    require(set(os.listdir("/sys/class/net")) == {"lo"})
    require(Path.cwd().parent.is_relative_to("/dev/shm"))
    require(os.environ.get("HOME") == "/nonexistent")
    require(resource.getrlimit(resource.RLIMIT_CORE)[0] == 0)
    here = Path(__file__).resolve().parent
    require(sys.argv[1:3] == ["-I", "-B"])
    require(sys.argv[3] in (str(here / "check_separate.py"), str(here / "archive_check.py")))
    # First launch sets the irreversible per-process filter. On the second
    # launch the same interpreter checks inheritance before reading a byte.
    if os.environ.pop("CAW_FIXTURE_SECOND", None) is None:
        restrict()
        os.environ["CAW_FIXTURE_SECOND"] = "1"
        os.execv("/usr/bin/python3", ["python3", "-I", "-B", *sys.argv])

    for family in (socket.AF_INET, socket.AF_INET6, socket.AF_UNIX):
        try:
            socket.socket(family, socket.SOCK_STREAM).close()
        except OSError as err:
            if err.errno == errno.EPERM:
                continue
        raise RuntimeError("Missing fixture restriction")
    sys.argv = sys.argv[3:]
    runpy.run_path(sys.argv[0], run_name="__main__")


if __name__ == "__main__":
    main()
