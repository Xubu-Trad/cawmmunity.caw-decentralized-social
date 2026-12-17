"""Verify the documented transfer directly from the ordinary archive files.

Compares a measurement to a prior independently computed report after replay.
It never feeds a reference balance or chosen post back into execution.
"""
import json
from pathlib import Path
import runpy
import sys

reader = runpy.run_path(str(Path(__file__).with_name("ordinary.py")))
need = reader["need"]


def verify(report, expected):
    need(not sys.flags.optimize and report["scope"] == "LOCAL_EELS_ORDINARY_ARCHIVE", "scope")
    need(expected["scope"] == "LOCAL_TWO_EXECUTION_READERS", "comparison scope")
    for k in ("blocksSha256", "nodesSha256", "accountViews"):
        need(report[k] == expected[k], k)
    history = report["privateHistory"]
    need([x["height"] for x in history] == [x["height"] for x in expected["accountViews"]]
         == [7, 13, 17, 19, 20, 25, 97, 98, 99, 169, 170], "all selected heights")
    need(report["directProofHeight"] == 170 and report["provedContracts"] == 4
         and report["earlierAccountsProved"] == 0, "direct paths")
    for row in history:
        label = "TERMINAL_ACCOUNT_PATHS" if row["height"] == 170 else "DERIVED_BY_REPLAY"
        need(row["basis"] == label, "provenance")
    by_height = {x["height"]: x["account"] for x in history}
    before, after, later = (by_height[n] for n in (19, 20, 97))
    need(before["tokenId"] == after["tokenId"] == later["tokenId"], "token")
    need(before["owner"] != after["owner"] == later["owner"], "owner")
    need(before["Epoch"] == "1" and after["Epoch"] == "2", "epoch")
    need(before["posts"] == after["posts"] and later["posts"][0]["Writer"] == before["owner"]
         and later["posts"][0] == before["posts"][0], "prior writer")
    keys = ["Credit", "Stake", "Direct", "Rewards", "Pending"]
    need(all(before[k] == after[k] and int(after[k]) >= 0 for k in keys), "balance change")
    need(int(before["Credit"]) > 0 and int(before["Stake"]) > 0, "funded")
    return dict(scope="DOCUMENTED_TRANSFER_COMPARISON", matchedViews=len(history),
                selectedAt=[19, 20, 97], transferAt=20, sameToken=True, changedOwner=True, epochAdvanced=True,
                originalWriterPreserved=True, unchangedAtTransfer=keys,
                positiveAtTransfer=[k for k in keys if int(before[k]) > 0],
                comparisonOnly=True, separateCustodyEstablished=False, signingAuthorityRecovered=False)


def file(path):
    return json.loads(reader["read_file"](path, 4 << 20), object_pairs_hook=reader["fields"])


if __name__ == "__main__":
    try:
        control, *args = sys.argv[1:]
        # Derive and check the history in this process. Do not accept a precomputed
        # private report or any provider's assertion about an account balance.
        report = reader["run"](["name", *args])
        result = verify(report, file(control))
    except Exception:
        sys.exit("INCOMPLETE. Check the replay, transfer and matching control.")
    print(json.dumps(result, indent=2))
