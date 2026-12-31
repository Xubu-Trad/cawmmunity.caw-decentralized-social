"""Optional local accounting cross-check. Only a trusted path and an optional mode flag."""
import hashlib
import hmac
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


def require(test):
    if not test:
        raise ValueError()


def comparison(nonce, records):
    require(type(nonce) is bytes and len(nonce) == 32)
    body = json.dumps(records, ensure_ascii=True, allow_nan=False,
                      separators=(",", ":")).encode("ascii")
    require(len(body) <= 262144)
    return hashlib.sha256(nonce + body).digest()


def compare_ids(posts, pool, publications):
    # This opt-in step is a trusted, locally built executable in the reviewed
    # source directory. An archive cannot name the executable or pass options.
    tool = HERE / "postid" / "postid"
    require(tool.resolve(strict=True) == tool and not tool.is_relative_to(Path.cwd()))
    for directory in (HERE, tool.parent):
        folder = directory.lstat()
        require(stat.S_ISDIR(folder.st_mode) and folder.st_uid == os.getuid()
                and not (folder.st_mode & 0o022))
    st = tool.lstat()
    require(stat.S_ISREG(st.st_mode) and st.st_uid == os.getuid() and
            st.st_nlink == 1 and not (st.st_mode & 0o7022) and (st.st_mode & 0o100))
    require(len(posts) == len(publications) == 4 and len(pool) == 20)
    nonce = os.urandom(32)
    packet = bytearray(nonce + pool)
    expected = hashlib.sha256(nonce)
    for i, (row, (token, event)) in enumerate(zip(posts, publications), 1):
        require(row[0] == i and len(token) == 32 and len(event) in range(128, 8289, 32))
        require(row[3] == "0x" + token.hex())
        post_id = bytes.fromhex(row[2][2:])
        require(len(post_id) == 32 and row[2] == "0x" + post_id.hex())
        expected.update(post_id)
        packet.extend(token)
        packet.extend(len(event).to_bytes(2, "big"))
        packet.extend(event)
    r = subprocess.run([str(tool)], input=packet, cwd=HERE,
                       env={"LANG": "C", "TZ": "UTC", "GOTRACEBACK": "none"},
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                       close_fds=True, timeout=10)
    require(r.returncode == 0 and r.stderr == b"" and len(r.stdout) == 32)
    require(hmac.compare_digest(expected.digest(), r.stdout))


def compare_ledger(node, root, frames, *, post_ids=False):
    require(len(frames) == 17)
    # Receipts are interpreted independently only after the full JS state,
    # block, receipt and earlier transfer proofs have passed.
    project = runpy.run_path(str(HERE / "second_ledger.py"))["project"]
    if post_ids:
        records, pool, publications = project(frames[3], frames[8], with_publications=True)
        compare_ids(records[4], pool, publications)
    else:
        records = project(frames[3], frames[8])
    nonce = os.urandom(32)
    packet = bytearray(nonce)
    for raw in (frames[3], *frames[7:10]):
        packet.extend(len(raw).to_bytes(4, "big"))
        packet.extend(raw)
    helper = HERE / "ledger_projection.mjs"
    # This pipe has no terminal. No equality value is ever written to a
    # participant's files, command line, log or final response.
    r = subprocess.run(
        [node, "--permission", "--allow-fs-read=" + str(root),
         "--allow-fs-read=" + str(helper), str(helper), str(root)],
        input=packet, cwd=HERE, env={"LANG": "C", "TZ": "UTC"},
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, close_fds=True, timeout=60)
    require(r.returncode == 0 and r.stderr == b"" and len(r.stdout) == 32)
    require(hmac.compare_digest(comparison(nonce, records), r.stdout))


def main():
    try:
        require(sys.platform == "linux" and sys.flags.isolated and sys.dont_write_bytecode)
        require(len(sys.argv) >= 2 and sys.argv[2:] in ([], ["--post-ids"]))
        post_ids = len(sys.argv) == 3
        require(set(os.listdir("/sys/class/net")) == {"lo"})
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        root = Path(sys.argv[1]).resolve(strict=True)
        node = Path(shutil.which("node")).resolve(strict=True)
        require(node.is_file() and not node.is_relative_to(Path.cwd()))
        reader, archive, frozen = [runpy.run_path(str(HERE / f)) for f in
                                   ("private_check.py", "archive_check.py", "replay_check.py")]
        frozen["check_source"](root, reader["REVISION"])
        outside = archive["directory"](3)
        retained = {k: reader["read_at"](3, k) for k in archive["PRIOR"] + archive["LATER"]}

        def both(frames):
            frozen["verify_history"](node, root, frames)
            compare_ledger(node, root, frames, post_ids=post_ids)

        mode = archive["verify"](reader, references=retained, replay=both)
        require(mode in ("practice", "observed"))
        require(mode == archive["verify"](reader, references=retained))
        require(outside == archive["directory"](3))
        require(all(reader["read_at"](3, k) == raw for k, raw in retained.items()))
        frozen["check_source"](root, reader["REVISION"])
    except (Exception, KeyboardInterrupt):
        print("INCONCLUSIVE. Keep records local. Stop and review privately.")
        return 2
    print("PRACTICE ONLY." if mode == "practice" else "OBSERVATION CLAIM ONLY.",
          "Proof replay, two local ledgers and all four post IDs agree." if post_ids else
          "Proof replay and two local ledgers agree.",
          "No custody, outage or public finality proved.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
