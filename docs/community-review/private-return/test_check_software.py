"""Exercise the optional source check on temporary copies of known source files."""
import json
import os
from pathlib import Path
from subprocess import run
import runpy
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
SCRIPT = "check_software.py"
tool = runpy.run_path(str(HERE / SCRIPT), run_name="source_test")
checked = tool["checked"]
TOOLS = tool["REVIEW"]
GOOD = "Source bytes agree. No archive read. No recovery, custody or origin verified."
BAD_TOOLS = "STOP. Check the 47b38ea3 software copy before building. Keep existing records untouched."
BAD_READER = "STOP. Check the 8a90899c reader sources. Keep existing records untouched."


def require(ok):
    if not ok:
        raise RuntimeError("Software preflight test incomplete")


def copy(inputs, source, target):
    for name, digest in inputs.items():
        content = checked(source, name, digest)
        path = target / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as stream:
            stream.write(content)


def main():
    require(sys.platform == "linux" and sys.flags.isolated and sys.dont_write_bytecode)
    require(len(sys.argv) == 1 and os.fstat(3).st_ino)
    with TemporaryDirectory(prefix="caw-software-", dir="/dev/shm") as work:
        root = Path(work)
        package = root / "review"
        frozen = root / "reader"
        src = os.open(HERE, tool["DIR"])
        try:
            copy(TOOLS, src, package)
        finally:
            os.close(src)
        (package / SCRIPT).write_bytes((HERE / SCRIPT).read_bytes())
        pins = json.loads((package / "reader-files.json").read_bytes())["sha256"]
        copy(pins, 3, frozen)
        # Replace the descriptor only in this test process with our disposable copy.
        handle = os.open(frozen, tool["DIR"])
        os.dup2(handle, 3)
        os.close(handle)
        count = 0

        def attempt(status, expected, *, args=(), give=True):
            nonlocal count
            p = run([sys.executable, "-I", "-B", SCRIPT, *args],
                    pass_fds=(3,) if give else (), cwd=package,
                    capture_output=True, text=True, timeout=10, env={"LC_ALL": "C"})
            require(p.returncode == status and p.stdout == expected + "\n" and p.stderr == "")
            count += 1

        attempt(0, GOOD)
        usage = "STOP. Use isolated Python and pass only the frozen source directory on descriptor 3."
        attempt(2, usage, give=False)
        attempt(2, usage, args=("fiction-only",))
        for dest, files, reason in [(package, TOOLS, BAD_TOOLS), (frozen, pins, BAD_READER)]:
            for name in files:
                path = dest / name
                data = path.read_bytes()
                path.write_bytes(data + b" ")
                attempt(2, reason)
                path.write_bytes(data)
        extra = package / "postid" / "another.go"
        extra.touch()
        attempt(2, BAD_TOOLS)
        extra.unlink()
        example = package / "archive_check.py"
        other = root / "copy"
        example.rename(other)
        attempt(2, BAD_TOOLS)
        example.symlink_to(other)
        attempt(2, BAD_TOOLS)
        example.unlink()
        other.rename(example)
        sub = frozen / "release"
        directory = root / "elsewhere"
        sub.rename(directory)
        sub.symlink_to(directory, target_is_directory=True)
        attempt(2, BAD_READER)
        sub.unlink()
        directory.rename(sub)
        attempt(0, GOOD)
        require(count == 58)
        print("58 software checks. Two clean matches and 56 expected refusals. Source copies only.")


if __name__ == "__main__":
    main()
