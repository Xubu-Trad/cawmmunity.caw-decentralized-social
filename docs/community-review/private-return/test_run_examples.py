"""Local negative controls for the fictional runner. No live data or services."""
import json
import os
from pathlib import Path
import resource
import runpy
import sys
import tempfile

HERE = Path(__file__).resolve(strict=True).parent


def require(ok):
    if not ok:
        raise ValueError()


def stops(call, *args):
    try:
        call(*args)
    except (ValueError, OSError):
        return
    raise RuntimeError()


def test():
    require(sys.platform == "linux" and sys.flags.isolated and sys.dont_write_bytecode)
    require(len(sys.argv) == 1 and os.listdir("/sys/class/net") == ["lo"])
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    os.umask(0o077)
    check = runpy.run_path(str(HERE / "run_examples.py"))
    check["restrict"]()
    check["scratch"]()
    with tempfile.TemporaryDirectory(dir="/dev/shm", prefix="caw-control-") as tmp:
        base = Path(tmp)
        check["private_copy"](base, 3)
        one = base / "reader"
        leaf = lambda path: [p for p in path.rglob("*") if p.is_file()]
        require(len(leaf(one)) == 37 and len(leaf(base / "tests")) == 24)
        unlisted = one / "unlisted.sample"
        unlisted.write_text("fictional marker")
        source = os.open(one, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
        try:
            with tempfile.TemporaryDirectory(dir=tmp) as copy:
                check["private_copy"](Path(copy), source)
                require(not (Path(copy) / "reader" / unlisted.name).exists())
            extras = check["FIXTURE_FILES"]
            require(len(extras) == 11)
            for name in extras:
                item = one / name
                prior = item.read_bytes()
                item.write_bytes(prior + b"x")
                with tempfile.TemporaryDirectory(dir=tmp) as dest:
                    stops(check["private_copy"], Path(dest), source)
                item.write_bytes(prior)
            item = one / next(iter(extras))
            item.unlink()
            with tempfile.TemporaryDirectory(dir=tmp) as dest:
                stops(check["private_copy"], Path(dest), source)
            item.symlink_to(unlisted)
            with tempfile.TemporaryDirectory(dir=tmp) as dest:
                stops(check["private_copy"], Path(dest), source)
        finally:
            os.close(source)

        example = json.loads((base / "tests" / "privacy-results.json").read_text())
        for row in example["cases"]:
            key = "ARCHIVE" if row["kind"] == "archive" else "WITNESS"
            text = json.dumps(row, separators=(",", ":")) + "\n" + check[key] + "\n"
            check["compare"](text, row, check[key])
            for invalid in (text[:-1], text + text, text + "marker\n", "",
                            text.replace('"independentCustody":false', '"independentCustody":true'),
                            text.replace('"full":', '"full":1')):
                stops(check["compare"], invalid, row, check[key])

        run = check["run"]
        cmd = [sys.executable, "-I", "-B", "-c"]
        require(run(cmd + ["print(1)"], base, {}) == "1\n")
        for broken in ("print(1); raise SystemExit(2)",
                       "print(1); import sys; print('marker',file=sys.stderr)",
                       "print('x'*9000)"):
            stops(run, cmd + [broken], base, {})
        # Child inherits the kernel restriction. No address is used.
        forbidden = "import socket; socket.socket(socket.AF_INET,socket.SOCK_STREAM)"
        stops(run, cmd + [forbidden], base, {})


if __name__ == "__main__":
    try:
        test()
    except (Exception, KeyboardInterrupt):
        print("INCOMPLETE. Fictional controls stopped.")
        sys.exit(2)
    print("Fictional controls passed. No custody or recovery result.")
