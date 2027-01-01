"""Run both public fictional examples privately. No participant record input.

Linux x86-64, isolated Python, only loopback, locally provisioned tools
and module cache. Descriptor 3 is a directory of pinned READER SOURCE.
This does not perform recovery, infer custody or publish a result.
"""
import ctypes as C
import errno
import hashlib
import json
import os
from pathlib import Path
import resource
import runpy
import shutil
import signal
import socket
import stat
import subprocess
import sys
import tempfile

CHECK = "d7ecf96bd68d30b39789a382c49887201baf92e3e6d5d727b35cb61b7c8aec08"
# Extra source used to CREATE public examples. The reader itself still
# has exactly its 26 prior pins. No dependency of the frozen reader changes.
FIXTURE_FILES = {
    "release/sepolia/replay/block-range/logbook/example/after.json": "26c132eab1ac200b3c2431df67b6be4ef39cf933ed9dbd9f4b5c8ddc16c98122",
    "release/sepolia/replay/block-range/logbook/example/before.json": "1a14a299c4238c04c903d67f6ba9e95cf4d02cceff575f8bf16b704c55056e75",
    "release/sepolia/replay/block-range/logbook/example/blocks.ndjson": "e048fa04cfc7b25d35c034979bbece5095e6176f4164d751a5adf309fc112c1d",
    "release/sepolia/replay/block-range/logbook/example/proofs.ndjson": "3f8c150e2cbd45f98c2a6b10292cc10e3c43a1b51c83795b12b3dbe43d0aa387",
    "release/sepolia/replay/block-range/logbook/example/receipts.ndjson": "1db4737fc722a276a5ebdc436eed19987b5840d94cf541cd10e1534832c9920f",
    "release/sepolia/observer/transport.mjs": "3f76b3187cf6f6fd914cb0f50ddc1860d2bbd9d0fbff57a5ba6cbbc25823cef8",
    "release/sepolia/replay/block-range/logbook/custody-archive-fixture.mjs": "a9eb14e4cb2a8e22fda40e2c2b9ca8da442da2dd1b6fc374f7c6eb05cf554429",
    "release/sepolia/replay/block-range/logbook/custody-dual.mjs": "105854ffad017d31f183c148a0f5e31f58bb1062481709931e7c6c0cac1e9dc2",
    "release/sepolia/replay/block-range/logbook/custody-witness.mjs": "aa63f434b50d3d96bf30733b31c526656c928b3ae9208aeb6744974ddca9d778",
    "release/sepolia/replay/block-range/logbook/photo-example.mjs": "018cb65b2c76d15a99a620bdf4205a1eb4f46a9cb4132a1aa422385a80c67306",
    "release/sepolia/replay/block-range/logbook/transfer-visit.mjs": "1a1bea8ef8620e53bb9202180140ce78535a35a5fe2bd446ae8a2031aad1a0df",
}
STOP = "INCOMPLETE. No recovery or custody result. Keep any records untouched."
OK = "Fictional cases only. 10 full matches, 96 expected stops and 14 file-only matches. No custody verified."
ARCHIVE = 'Fictional, one operator. No witness or custody evidence. {"matches":4,"excluded":8,"missing":17,"resealed":14,"disagree":21,"unsafe":6}'
WITNESS = 'Synthetic witness records only. Six matches, thirty stops including fourteen byte-only matches.'


def require(value):
    if not value:
        raise ValueError()


def scratch():
    # Linux x86-64. Check the mounted filesystem without enumerating
    # host paths. A directory called /dev/shm alone is not sufficient.
    require(sys.platform == "linux" and os.uname().machine == "x86_64")
    fd = os.open("/dev/shm", os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        fs = C.CDLL(None).fstatfs
        fs.argtypes, fs.restype = [C.c_int, C.c_void_p], C.c_int
        fields = (C.c_long * 64)()
        require(fs(fd, C.byref(fields)) == 0 and fields[0] == 0x01021994)  # TMPFS_MAGIC
        require(not (os.fstatvfs(fd).f_flag & os.ST_NOEXEC))
    finally:
        os.close(fd)


def restrict():
    # The Node parent needs anonymous Unix socket pairs to start children.
    # Every actual reader also inherits fixture_guard's stronger filter.
    class Arg(C.Structure):
        _fields_ = [("arg", C.c_uint), ("op", C.c_int),
                    ("a", C.c_uint64), ("b", C.c_uint64)]

    lib = C.CDLL("libseccomp.so.2")
    ptr, word = C.c_void_p, C.c_uint32
    signatures = [
        ("seccomp_init", ptr, [word]),
        ("seccomp_release", None, [ptr]),
        ("seccomp_rule_add_array", C.c_int, [ptr, word, C.c_int, C.c_uint, C.POINTER(Arg)]),
        ("seccomp_syscall_resolve_name", C.c_int, [C.c_char_p]),
        ("seccomp_load", C.c_int, [ptr]),
    ]
    for name, returns, args in signatures:
        fn = getattr(lib, name)
        fn.restype, fn.argtypes = returns, args
    ctx = lib.seccomp_init(0x7fff0000)
    require(ctx)

    def deny(name, arg=None, reason=errno.EPERM):
        nr = lib.seccomp_syscall_resolve_name(name.encode("ascii"))
        require(nr >= 0)
        argp = C.byref(arg) if arg is not None else None
        require(lib.seccomp_rule_add_array(ctx, 0x00050000 | reason, nr,
                                            int(arg is not None), argp) == 0)
    try:
        deny("socket", Arg(0, 1, socket.AF_NETLINK, 0))
        deny("socket", Arg(2, 1, socket.NETLINK_ROUTE, 0))
        deny("socketpair", Arg(0, 1, socket.AF_UNIX, 0))
        for name in ("connect", "accept", "accept4", "listen"):
            deny(name)
        for name in ("io_uring_setup", "io_uring_enter", "io_uring_register"):
            deny(name, reason=errno.ENOSYS)
        require(lib.seccomp_load(ctx) == 0)
    finally:
        lib.seccomp_release(ctx)
    for family in (socket.AF_INET, socket.AF_INET6, socket.AF_UNIX):
        try:
            socket.socket(family, socket.SOCK_STREAM).close()
        except PermissionError as e:
            if e.errno == errno.EPERM:
                continue
        raise RuntimeError()


def private_copy(tmp, frozen):
    # The launcher and the local toolchain must already be trusted. Stage
    # only the exact software bytes. No .git, prebuilt helper or user files.
    base = Path(__file__).resolve(strict=True).parent
    file = base / "check_software.py"
    require(stat.S_ISREG(file.lstat().st_mode) and file.stat().st_size < 65536)
    body = file.read_bytes()
    require(hashlib.sha256(body).hexdigest() == CHECK)
    check = tmp / "verified.py"
    check.write_bytes(body)
    api = runpy.run_path(str(check))
    root = os.open(base, api["DIR"])
    try:
        pins = api["check_tools"](root)
        require(len(api["REVIEW"]) == 24 and len(pins) == 26)
        require(not (set(pins) & set(FIXTURE_FILES)))
        pins = {**pins, **FIXTURE_FILES}
        for folder, orig, files in (("tests", root, api["REVIEW"]), ("reader", frozen, pins)):
            for name, expected in files.items():
                data = api["checked"](orig, name, expected)
                dest = tmp / folder / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open("xb") as out:
                    out.write(data)
    finally:
        os.close(root)


def run(args, cwd, env):
    child = subprocess.Popen(args, cwd=cwd, env=env, close_fds=True,
                             start_new_session=True, stdin=subprocess.DEVNULL,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        out, err = child.communicate(timeout=600)
    except BaseException:
        if child.poll() is None:
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        child.wait()
        raise
    require(child.returncode == 0 and not err and len(out) <= 8192)
    return out.decode("utf-8")


def compare(out, expected, summary):
    # Require an exact pair of lines. A prefix, a partial result after a
    # failed save, a second verdict or identifying text never counts.
    rows = out.split("\n")
    require(len(rows) == 3 and rows[1] == summary and rows[2] == "")
    require(rows[0] == json.dumps(expected, separators=(",", ":")))


def perform(tmp, tools, modcache):
    copy, source = tmp / "tests", tmp / "reader"
    go, node = tools
    env = {
        "HOME": str(tmp), "TMPDIR": str(tmp), "TZ": "UTC", "LC_ALL": "C.UTF-8",
        "PATH": os.pathsep.join([str(go.parent), str(node.parent), "/usr/bin", "/bin"]),
        "GOPATH": str(tmp / "go"), "GOMODCACHE": str(modcache),
        "GOCACHE": str(tmp / "build"), "GOWORK": "off", "GOENV": "off",
        "GOPROXY": "off", "GOSUMDB": "off", "GOAUTH": "off",
        "GOTOOLCHAIN": "local", "GOTELEMETRY": "off", "GOFLAGS": "",
        "CGO_ENABLED": "0", "GOMAXPROCS": "2", "GOMEMLIMIT": "512MiB",
    }
    build = copy / "postid"
    run([go, "mod", "verify"], build, env)
    run([go, "test", "-mod=readonly", "-count=1", "./..."], build, env)
    run([go, "build", "-mod=readonly", "-buildvcs=false", "-trimpath",
         "-o", "postid", "."], build, env)
    rows = json.loads((copy / "privacy-results.json").read_bytes())["cases"]
    expected = {a["kind"]: a for a in rows}
    one = run([node, "separate_example.mjs", source, "--privacy-test"], copy, env)
    compare(one, expected["archive"], ARCHIVE)
    two = run([node, "replay_interop.mjs", source, "--witness-record", "--privacy-test"], copy, env)
    compare(two, expected["witness"], WITNESS)


def main():
    try:
        require(sys.platform == "linux" and os.uname().machine == "x86_64")
        require(sys.flags.isolated and sys.dont_write_bytecode and len(sys.argv) == 1)
        require(os.listdir("/sys/class/net") == ["lo"])
        require(stat.S_ISDIR(os.fstat(3).st_mode))
        require(all(not stat.S_ISSOCK(os.fstat(fd).st_mode) for fd in [0, 1, 2]))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        os.umask(0o077)
        restrict()
        scratch()
        tools = [Path(shutil.which(n)).resolve(strict=True) for n in ("go", "node")]
        cache = Path(os.environ["GOMODCACHE"])
        require(cache.is_absolute() and cache.is_dir())
        cache = cache.resolve(strict=True)
        with tempfile.TemporaryDirectory(dir="/dev/shm", prefix="caw-software-") as tmp:
            path = Path(tmp)
            require(path.resolve(strict=True) == path)
            require(path.stat().st_uid == os.geteuid() and stat.S_IMODE(path.stat().st_mode) == 0o700)
            private_copy(path, 3)
            perform(path, tools, cache)
    except (Exception, KeyboardInterrupt):
        print(STOP)
        return 2
    print(OK)
    return 0


if __name__ == "__main__":
    sys.exit(main())
