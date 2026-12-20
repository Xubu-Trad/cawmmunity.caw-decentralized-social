"""Public rehearsal of the command line and its refusal boundary.

The headers and transaction commitments are fictional. The account
responses are genuine proofs for a different invented header. Nothing in
this exercise can authorize or recover a real account.
"""
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
fixture = runpy.run_path(str(here / "test_replay_slots.py"))
sample, hx, write = (fixture[k] for k in ("example", "hx", "write"))


def check(isolated):
    frames, groups, tip = sample()
    program = here / ("offline-job.mjs" if isolated else "proof-repair.mjs")
    env = {k: os.environ[k] for k in ("CAW_EELS_SOURCE", "CAW_EELS_PYTHON")}
    example = here.parent / "logbook" / "example"
    node = shutil.which("node")
    assert node and Path(node).is_absolute()

    with tempfile.TemporaryDirectory(prefix="caw-invented-") as directory:
        job = Path(directory).resolve()
        inputs = job / "incoming"
        inputs.mkdir(mode=0o700)
        out = job / "answer.ndjson"

        def invoke(mode, status=0):
            call = subprocess.run(
                [node, str(program), mode, str(job), "5", "7", tip, "0"*64],
                cwd=job, capture_output=True, env=env, timeout=120)
            assert call.returncode == status and not out.exists()
            if status:
                assert not call.stdout and call.stderr.startswith(b"INCOMPLETE.")
                assert not any(x in call.stderr for x in [b"0x", b"Traceback", bytes(job)])
                return None
            report = json.loads(call.stdout)
            assert report["executionChecked"] is False
            assert report.get("outerReaderIsolated", False) is isolated
            return report["missing"]

        write(inputs/"headers.ndjson", reversed(frames))
        write(inputs/"part-1.ndjson", [hx(groups[i][0]) for i in (4, 2, 1)])
        need = [{"block": 3, "hash": frames[2]["hash"]}]
        assert invoke("--plan") == need

        # A late block has internally self-consistent bytes but is still
        # outside the prefix. Repair restarts only with the necessary group.
        extra = inputs/"part-2.ndjson"
        write(extra, [hx(groups[7][0])])
        invoke("--plan", 2)
        extra.unlink()
        assert invoke("--plan") == need
        write(inputs/"part-3.ndjson", [hx(groups[3][0])])
        assert invoke("--plan") == []

        # A complete plan cannot stand in for a checked result.
        proofs = [json.loads(row) for row in (example/"proofs.ndjson").read_bytes().splitlines()]
        write(inputs/"accounts.ndjson", proofs)
        write(job/"queries.ndjson", [dict(jsonrpc="2.0", id=1, method="eth_getProof", params=[
            proofs[0]["address"], ["0x"+"00"*32],
            dict(blockHash=frames[4]["hash"], requireCanonical=True)])])
        invoke("--answer", 2)
        invoke("--trial-answer", 2)
        assert not any(p.name.startswith(".part-") for p in job.iterdir())
    return dict(isolated=isolated, missingBlock=3, laterGroupRejected=True,
                samePlanAfterInterruption=True, allRequiredGroupsLocated=True,
                foreignAccountsRejectedInBothModes=True, proofsIssued=0)


if __name__ == "__main__":
    if sys.flags.optimize or sys.argv[1:] not in ([], ["--isolated"]):
        sys.exit("Use the pinned interpreter with assertions and optional --isolated.")
    try:
        result = check(bool(sys.argv[1:]))
    except Exception:
        sys.exit("INCOMPLETE. Check the public example, paths and runtime isolation.")
    print(json.dumps(result, indent=2))
