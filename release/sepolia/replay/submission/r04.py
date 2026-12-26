"""Compare the fixed #7 / R-04 gas table with the original receipts and EELS.
Read two public zips as data only. This does not verify a live relay.
"""
import csv
from hashlib import sha256
from io import BytesIO, StringIO
import json
from pathlib import Path
import stat
import sys
from zipfile import ZipFile

E01 = "216c5ffde44fc6bd07d6c7a61b949ba0999322d51b6a7a205257264f8fd5c939"
R04 = "307dd32f903fa6ae7cfaf0af3409f6ced14a181273d2e9824dff2990c388be74"
PREFIX = "CAWmmunity_Issue7_E01_Evidence/"


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read(path, pin=None):
    s = path.lstat()
    check(stat.S_ISREG(s.st_mode) and 0 < s.st_size <= 32 << 20, "input size or type")
    with path.open("rb") as f:
        data = f.read((32 << 20) + 1)
    check(len(data) == s.st_size and (not pin or sha256(data).hexdigest() == pin), "input digest")
    return data


def receipts(raw):
    with ZipFile(BytesIO(raw)) as z:
        def load(name):
            return json.loads(z.read(PREFIX + name + ".json"))
        setup = iter(load("EXECUTION_LOGS/setup-transactions"))
        messages = [m for m in load("OBSERVATIONS") if m["receipt"] is not None]
        # Each transaction identity can recur after snapshot rollback. Preserve
        # trace order and occurrence. Never index the rows by hash alone.
        cursor = 0
        last = paired = None
        entries = []
        for item in load("EXECUTION_LOGS/parent-rpc"):
            op = item["request"]["method"]
            value = item.get("response", {}).get("result")
            if op == "eth_sendRawTransaction":
                row = next(setup)
                check(row["hash"] == value and row["raw"] == item["request"]["params"][0], "setup")
                last = value
                entries.append(("setup_or_case", row["receipt"]))
            if op != "eth_getTransactionReceipt" or not value:
                continue
            seen = item["request"]["params"][0]
            if seen == paired:
                paired = None
                continue
            if seen == last:
                continue
            check(seen == messages[cursor]["worker"]["rawHash"], "post order")
            for _ in range(2 if cursor in (4, 6) else 1):
                row = messages[cursor]
                if row["worker"]["rawHash"] != seen:
                    paired = row["worker"]["rawHash"]
                entries.append(("post", row["receipt"]))
                cursor += 1
        check(not list(setup) and cursor == len(messages) == 23 and len(entries) == 38, "coverage")
        return entries


def reported(raw):
    with ZipFile(BytesIO(raw)) as z:
        check(sorted(z.namelist()) == ["MANIFEST.sha256", "SUMMARY.md", "historical-gas.csv"], "members")
        names = ["SUMMARY.md", "historical-gas.csv"]
        manifest = [sha256(z.read(n)).hexdigest() + "  " + n for n in names]
        check(z.read("MANIFEST.sha256").decode().splitlines() == manifest, "manifest")
        return list(csv.reader(StringIO(z.read(names[1]).decode("ascii"))))


def compare(rows, entries, replay):
    check(rows[0] == "sequence kind block position status gas cumulativeGas logs projectionGroupsMatched".split(), "head")
    check(len(rows) - 1 == len(entries) == len(replay) == 38, "rows")
    for i, ((kind, receipt), fields, tx) in enumerate(zip(entries, rows[1:], replay), 1):
        parts = [int(receipt[k], 16) for k in ("blockNumber", "transactionIndex", "status", "gasUsed", "cumulativeGasUsed")]
        expected = [i, kind, *parts, len(receipt["logs"]), 8]
        check(fields == list(map(str, expected)), f"public row {i}")
        check(tx["exact"] is True and tx["success"] is bool(parts[2]) and type(tx["gas"]) is int
              and tx["gas"] == parts[3] and type(tx["logs"]) is int and tx["logs"] == len(receipt["logs"])
              and (tx["action"] is not None) == (kind == "post"), f"replay row {i}")
    return {"rows": 38, "setupOrCase": 15, "posts": 23, "reportedGroups": 304,
            "independentlyRecheckedAllGroups": False, "publicInclusion": False}


if __name__ == "__main__":
    original, outside, result = map(Path, sys.argv[1:])
    records = receipts(read(original, E01))
    table = reported(read(outside, R04))
    replay = json.loads(read(result))["routes"]
    check(replay["inputSHA256"] == E01, "EELS fixture")
    print(json.dumps(compare(table, records, replay["receipts"])))
