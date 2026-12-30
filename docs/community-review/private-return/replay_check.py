"""Optional proof replay of an already retained, fixed-shape history.

Pass only the trusted code checkout on the command line. The current
directory and descriptor 3 are the same private inputs as archive_check.
Nothing is staged on disk or sent to an account search or provider.
"""
import hashlib
import json
import os
from pathlib import Path
import resource
import runpy
import shutil
import stat
import subprocess
import sys

HERE = Path(__file__).resolve().parent


def require(ok):
    if not ok:
        raise ValueError()


def check_source(root, revision):
    # A source identifier inside the candidate is not a trust anchor.
    # Use separately reviewed code on trusted, stable local storage.
    spec = json.loads((HERE / "reader-files.json").read_bytes())
    require(spec["revision"] == revision and len(spec["sha256"]) == 26)
    require(root.is_dir() and not root.is_relative_to(Path.cwd()))
    require(not Path.cwd().is_relative_to(root) and "*" not in str(root))
    for name, want in spec["sha256"].items():
        file = root / name
        require(file.is_relative_to(root) and file.resolve(strict=True) == file)
        info = file.lstat()
        require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= 256 * 1024)
        require(hashlib.sha256(file.read_bytes()).hexdigest() == want)


def verify_history(node, root, frames):
    require(len(frames) == 17)
    packet = bytearray()
    for block in frames:
        packet.extend(len(block).to_bytes(4, "big"))
        packet.extend(block)
    # No inherited directory or terminal. The terminal receives one fixed
    # sentence only after both the replay and a fresh byte check succeed.
    script = HERE / "replay-bytes.mjs"
    result = subprocess.run(
        [node, "--permission", "--allow-fs-read=" + str(root),
         "--allow-fs-read=" + str(script), str(script), str(root)],
        input=packet, cwd=HERE, env={"LANG": "C", "TZ": "UTC"},
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, close_fds=True, timeout=60)
    require(result.returncode == 0 and result.stdout == b"MATCHED_FIXED_HISTORY\n"
            and result.stderr == b"")


def main():
    try:
        require(sys.platform == "linux" and sys.flags.isolated and sys.dont_write_bytecode)
        require(len(sys.argv) == 2 and set(os.listdir("/sys/class/net")) == {"lo"})
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        root = Path(sys.argv[1]).resolve(strict=True)
        node = Path(shutil.which("node")).resolve(strict=True)
        require(node.is_file() and not node.is_relative_to(Path.cwd()))
        reader = runpy.run_path(str(HERE / "private_check.py"))
        archive = runpy.run_path(str(HERE / "archive_check.py"))
        check_source(root, reader["REVISION"])
        outside = archive["directory"](3)
        retained = {k: reader["read_at"](3, k) for k in archive["PRIOR"] + archive["LATER"]}
        mode = archive["verify"](reader, references=retained,
                                 replay=lambda frames: verify_history(node, root, frames))
        # A swap or interruption during proof replay cannot leave a positive report.
        require(mode == archive["verify"](reader, references=retained))
        require(outside == archive["directory"](3))
        require(all(reader["read_at"](3, k) == raw for k, raw in retained.items()))
        check_source(root, reader["REVISION"])
    except (Exception, KeyboardInterrupt):
        print("INCONCLUSIVE. Keep records local. Stop and review privately.")
        return 2
    print("PRACTICE ONLY." if mode == "practice" else "OBSERVATION CLAIM ONLY.",
          "Files and reconstructed history agree. No custody, outage or public finality proved.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
