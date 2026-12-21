"""Change public test rows in memory and make sure a matching total is insufficient."""
import copy
import json
from pathlib import Path
import sys
import tempfile
from carrier_check import compare
import r04


def rejects(f):
    try:
        f()
    except ValueError:
        return
    raise AssertionError("bad evidence accepted")


def main(archive, table, original, log):
    rows = r04.reported(r04.read(table, r04.R04))
    entries = r04.receipts(r04.read(archive, r04.E01))
    txs = json.loads(r04.read(original))["routes"]["receipts"]
    r04.compare(rows, entries, txs)
    for i in range(1, 39):
        altered = copy.deepcopy(rows)
        altered[i][5] = str(int(altered[i][5]) + 1)
        rejects(lambda: r04.compare(altered, entries, txs))
    moved = rows.copy()
    moved[2], moved[3] = rows[3], rows[2]
    rejects(lambda: r04.compare(moved, entries, txs))

    data = log.read_text()
    line = next(s for s in data.splitlines() if s.startswith("RESULT "))
    obj = json.loads(line[7:])
    fields = [("Hash", "same"), ("Charge", "0"), ("Residual", "2"),
              ("Payer", "somebody else"), ("ID2", "1"), ("ID3", "1"),
              ("GasWei", "0"), ("Gas", 0)]
    with tempfile.TemporaryDirectory() as tmp:
        fake = Path(tmp) / "rewritten"
        def fails(other):
            fake.write_text(data.replace(line, "RESULT "+json.dumps(other)))
            rejects(lambda: compare(archive, fake))
        for key, replacement in fields:
            other = copy.deepcopy(obj)
            other["Cases"][0]["Results"][0][key] = replacement
            fails(other)
        other = copy.deepcopy(obj)
        other["Cases"][0] = other["Cases"][1]
        fails(other)
        other = copy.deepcopy(obj)
        lost = next(c for c in other["Cases"] if c["Fault"] == "lost")
        lost["Results"][1]["GasWei"] = "1"
        fails(other)
        fake.write_text(data.replace("CLOCK 0 ", "CLOCK 1 ", 1))
        rejects(lambda: compare(archive, fake))
    print("39 historical and 11 transport changes refused")


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
