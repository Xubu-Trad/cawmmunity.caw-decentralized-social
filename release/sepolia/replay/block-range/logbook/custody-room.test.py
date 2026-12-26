"""Exercise separate role mounts. Only a rehearsal, never an observed run."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from time import sleep

ROOM = Path(__file__).resolve().with_name("custody-room.py")
ROLES = ("a", "b", "witness")


def need(ok, label):
    if not ok:
        raise ValueError(label)


def text(path):
    return path.read_text().rstrip("\n")


def put(path, data):
    with path.open("xb") as f:
        f.write(data)


def exercise(path, revision, kind, out):
    source = {k: path / k / "data" for k in "ab"}
    source["witness"] = "-"
    notes = {k: out / k for k in ROLES}
    for key in notes:
        notes[key].mkdir(mode=0o700)
    log = notes["witness"]
    counts = {"refused": 0, "success": 0}

    def run(role, op, values, refuse=False, store=None):
        result = subprocess.run([sys.executable, "-I", "-B", str(ROOM), role,
                                 str(store or source[role]), str(notes[role])],
                                input=json.dumps(dict(op=op, **values)).encode(),
                                capture_output=True, timeout=920)
        label = role + " / " + op
        if refuse:
            need(result.returncode == 2 and not result.stdout, label + " accepted")
            counts["refused"] += 1
            return
        need(result.returncode == 0 and not result.stderr, label + " refused")
        counts["success"] += 1
        body = json.loads(result.stdout)
        return body, result.stdout

    def move(op, **values):
        # A timing control for practice only. No real clock observation.
        sleep(0.12)
        return run("witness", op, dict(error="40", **values))[0]

    for role in ROLES:
        audit, _ = run(role, "probe", {})
        need(audit["interfaces"] == ["lo"] and audit["archive"] == (
            "absent" if role == "witness" else "read-only"), "mounts")
    run("witness", "probe", {}, True, source["a"])
    run("a", "probe", {"name": "not-an-input"}, True)
    run("b", "probe", {}, True, notes["b"])
    base = dict(kind=kind, round=text(path / "round"), reference=text(path / "ref"))
    evidence = dict(base, revision=revision, a=text(path / "a/notes/offer"),
                    b=text(path / "b/notes/offer"), seal=text(path / "a/notes/seal"))
    params, backup_pins = {}, {}
    for role in "ab":
        held = path / role / "notes"
        backup_pins[role] = text(held / "backup")
        put(notes[role] / "card.json", (held / "card").read_bytes())
        params[role] = dict(evidence, cardPin=text(held / "pin"))
        _, arrived = run(role, "attend", params[role])
        put(log / (role + "-arrival.json"), arrived)
    locked = move("lock", run="practice", **evidence)["nextPin"]
    armed = move("arm", prior=locked, observation="practice")["nextPin"]
    stopped = move("stopped", prior=armed, observation="practice")["nextPin"]
    issued = move("issue", prior=stopped)
    pin, q = issued["nextPin"], issued["challenge"]
    first, answers = {}, {}
    books = []
    for role in "ab":
        run(role, "solo", dict(base, backup="ad"*32), True)
        _, book = run(role, "solo", dict(base, backup=backup_pins[role]))
        books.append(book)
        prior = path / role / "notes/recovery"
        if prior.exists():
            need(book == prior.read_bytes(), "original recovery")
        first[role] = dict(params[role], issued=pin, challenge=q, backup=backup_pins[role])
        _, local = run(role, "hold", first[role])
        put(log / (role + "-first.json"), local)
        _, repeated = run(role, "hold", first[role])
        need(local == repeated, "durable retry")
        run(role, "release", dict(first[role], pairPin="ab"*32), True)
        if role == "a":
            run("witness", "freeze", dict(issued=pin, error="40"), True)
    need(books[0] == books[1], "full private outputs")
    pair = move("freeze", issued=pin)["pairPin"]
    for role in "ab":
        put(notes[role] / "frozen.json", (log / "frozen.json").read_bytes())
        run(role, "release", dict(first[role], pairPin="12"*32), True)
        first[role]["pairPin"] = pair
        answers[role] = run(role, "release", first[role])[0]["response"]
    for role, other in (("a", "b"), ("b", "a")):
        _, report = run(role, "report", dict(params[role], challenge=q, peer=answers[other]))
        put(notes[role] / "outcome.json", report)
        put(log / (role + "-report.json"), report)
        _, opening = run(role, "open", first[role])
        put(log / (role + "-opening.json"), opening)
    final = move("review", prior=pin)["finalPin"]
    run("witness", "audit", dict(issued=pin, pairPin=pair, finalPin="13"*32), True)
    check, _ = run("witness", "audit", dict(issued=pin, pairPin=pair, finalPin=final))
    need(check["practice"] is True and check["beforeExchangeCommitmentsMatched"] == 2
         and check["reciprocalRepliesMatch"] and not check["independentCustody"]
         and not check["builderAbsenceProved"] and not check["publicFinality"], "scope")
    return {**counts, **{k: check[k] for k in ("blocks", "views", "receipts", "failed",
            "names", "posts", "changes", "comparedStorageHeights", "independentCustody",
            "builderAbsenceProved", "practice")}}


def invented(root):
    import secrets
    def node(script, *args):
        p = subprocess.run(["node", script + ".mjs", *args], cwd=ROOM.parent, capture_output=True,
                           check=True, timeout=240)
        return json.loads(p.stdout)

    round_id = secrets.token_hex(32)
    put(root / "round", round_id.encode())
    fp = node("custody-sample", "observer", round_id)["fingerprint"]
    put(root / "ref", fp.encode())
    args, offers = {}, []
    for role, mode in [("a", "records"), ("b", "held")]:
        note, dest = root / role / "notes", root / role / "data"
        note.mkdir(mode=0o700, parents=True)
        node("custody-sample", "holder", round_id, mode, fp, dest)
        data = ["example-paths", mode, round_id, fp, dest]
        args[role] = [role, *data]
        offer = node("custody-holder", "offer", *args[role])["offer"]
        offers.append(offer)
        put(note / "offer", offer.encode())
        backup = node("custody-holder", "backup-pin", "solo", *data)["backupPin"]
        put(note / "backup", backup.encode())
    for role in "ab":
        note = root / role / "notes"
        seal = node("custody-holder", "confirm", *args[role], *offers)["seal"]
        put(note / "seal", seal.encode())
        pin = node("custody-holder", "record", *args[role], note / "card",
                   *offers, seal)["privateCardSHA256"]
        put(note / "pin", pin.encode())


if __name__ == "__main__":
    os.umask(0o077)
    need(len(sys.argv) == 1, "public example only")
    with tempfile.TemporaryDirectory(dir="/tmp", prefix="caw-isolated-") as tmp:
        folder = Path(tmp).resolve()
        invented(folder)
        (folder / "notes").mkdir(mode=0o700)
        result = exercise(folder, "11" * 20, "example-paths", folder / "notes")
        need(result["posts"] == result["names"] == 2 and result["receipts"] == 17, "counts")
        print(json.dumps(result))
