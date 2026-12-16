"""Transport public R-02 inputs only. This program does not run archive contents.

The receiver must have an expected SHA-256 obtained separately. These checks
identify bytes, not chain trust, operator identity or correctness of the data.
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
MAX = 64 * 1024**2
MEMBER = 4 * 1024**2
CONTROL = "12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73"
PERIODS = "9fa0cae359f3f066b277e2db4e0d7fb14799049a9458a4272eb1eb7745f9be05"
POINT = "0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5"
RECORDS = ["panda", "thirdweb", "publicnode", "tenderly"]
ROWS = {"observations": "network block receipts pair link middle child parent tip pre",
        "observations/state": "network before after"}
WITNESS = re.compile(r"(?:chain|header|origin|parent|payload|(?:code|sibling)-0x[a-f0-9]{64}|proof-[0-9]{1,3}-[0-9]{1,5})\.json")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def bytes_of(f, limit=MEMBER):
    require(f.is_file() and f.resolve() == f.absolute() and f.stat().st_size <= limit, "invalid input")
    with f.open("rb") as stream:
        body = stream.read(limit + 1)
    require(0 < len(body) <= limit, "size")
    return body


def period_list():
    body = bytes_of(HERE.parent / "checkpoint-cases/periods.sha256")
    require(digest(body) == PERIODS, "period lock")
    entries = {row.split()[1]: row.split()[0] for row in body.decode().splitlines()}
    require(len(entries) == 35, "period count")
    return entries


def recognized(name, periods):
    parts = name.split("/")
    if len(parts) == 2 and parts[0] == "periods":
        return parts[1] in periods
    if len(parts) == 2 and parts[0] == "witness":
        return bool(WITNESS.fullmatch(parts[1]))
    if len(parts) in (3, 4):
        group = "/".join(parts[:-2])
        return (group in ROWS and parts[-2] in RECORDS and
                parts[-1] in [s + ".json" for s in (ROWS[group] + " observation").split()])
    return name == "control.ssz"


def validated(files):
    periods = period_list()
    require(len(files) <= 1024 and sum(map(len, files.values())) < MAX, "record limits")
    for name, body in files.items():
        require(recognized(name, periods), "unexpected file")
        require(0 < len(body) <= MEMBER, "entry size")
    require(digest(files["control.ssz"]) == CONTROL, "retained input")
    for name, expected in periods.items():
        require(digest(files["periods/" + name]) == expected, "different committee input")
    for name in ("chain", "origin", "parent", "header", "payload"):
        require("witness/" + name + ".json" in files, "missing input")
    origin = json.loads(files["witness/origin.json"])
    require(origin == {"version": 1, "block": 12332195, "slot": 11789247, "hash": POINT,
                       "beacon": "https://lodestar-sepolia.chainsafe.io",
                       "execution": origin["execution"]} and
            origin["execution"] in ("https://rpc.sepolia.ethpandaops.io", "https://sepolia.rpc.thirdweb.com"),
            "witness origin")
    for group, keys in ROWS.items():
        for name in RECORDS:
            stem = group + "/" + name + "/"
            meta = json.loads(files[stem + "observation.json"])
            require(meta["source"] == name and set(meta["results"]) == set(keys.split()), "provider plan")
            for key, row in meta["results"].items():
                result = files.get(stem + key + ".json")
                if "sha256" in row:
                    require(result and digest(result) == row["sha256"] and len(result) == row["bytes"],
                            "missing or changed response")
                else:
                    require(result is None and key in ("pair", "link", "before", "after") and
                            any(k in row for k in ("rpcError", "http", "failure", "null")),
                            "unrecorded failure")
    return files


def bundle(periods, observations, witness, retained):
    files = {"control.ssz": bytes_of(retained)}
    for name in period_list():
        files["periods/" + name] = bytes_of(periods / name)
    for f in sorted(witness.iterdir()):
        require(WITNESS.fullmatch(f.name), "unexpected witness entry")
        files["witness/" + f.name] = bytes_of(f)
        require(len(files) <= 1024 and sum(map(len, files.values())) < MAX, "witness limits")
    for group in ROWS:
        for name in RECORDS:
            for f in sorted((observations / Path(group).relative_to("observations") / name).iterdir()):
                target = group + "/" + name + "/" + f.name
                require(recognized(target, {}), "unexpected observation")
                files[target] = bytes_of(f)
                require(sum(map(len, files.values())) < MAX, "response limits")
    return validated(files)


def index(files):
    return "".join(digest(data) + "  " + key + "\n" for key, data in sorted(files.items())).encode()


def write_zip(files):
    # Deterministic and bounded. Use data entries only, without symlinks, paths
    # from a sender's machine, clock metadata, compression or an executable.
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", allowZip64=False) as archive:
        for name, data in sorted({**files, "SHA256SUMS": index(files)}.items()):
            entry = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | 0o600) << 16
            archive.writestr(entry, data, compress_type=zipfile.ZIP_STORED)
    require(out.tell() <= MAX, "transport limit")
    return out.getvalue()


def read_zip(data, expected):
    require(len(data) <= MAX and digest(data) == expected, "different transport")
    files = {}
    periods = period_list()
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        require(0 < len(entries) <= 1025 and sum(e.file_size for e in entries) <= MAX, "transport limits")
        for item in entries:
            name = item.filename
            require(item.orig_filename == name and name not in files and
                    (name == "SHA256SUMS" or recognized(name, periods)), "invalid path")
            require(not item.flag_bits and not item.extra and item.compress_type == zipfile.ZIP_STORED
                    and item.compress_size == item.file_size and 0 < item.file_size <= MEMBER
                    and stat.S_ISREG(item.external_attr >> 16), "bad entry")
            files[name] = archive.read(item)
    catalog = files.pop("SHA256SUMS")
    require(index(files) == catalog and write_zip(files) == data, "non-canonical transport")
    return validated(files)


def save_new(path, data):
    with path.open("xb") as out:
        out.write(data)


def materialize(files, dest):
    # Never call extractall. These names were checked before creating any output.
    validated(files)
    require(dest.resolve() == dest.absolute() and not dest.exists(), "fresh destination required")
    with tempfile.TemporaryDirectory(dir=dest.parent) as folder:
        base = Path(folder) / "content"
        for name, data in files.items():
            path = base / name
            path.parent.mkdir(exist_ok=True, parents=True)
            save_new(path, data)
        save_new(base / "SHA256SUMS", index(files))
        require(not dest.exists(), "destination changed")
        base.rename(dest)


def description(raw, files):
    return dict(sha256=digest(raw), inventory=digest(index(files)), size=len(raw), records=len(files),
                sections={prefix: digest(index({name: v for name, v in files.items()
                                                  if name.split("/")[0] == prefix}))
                          for prefix in ["periods", "observations", "witness", "control.ssz"]},
                scope="TRANSPORT_ONLY", independentlyOperated=False, checkpointAuthenticated=False,
                executionVerified=False, publicAcceptance=False)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(required=True, dest="op")
    pack = sub.add_parser("pack")
    for key in ("periods", "observations", "witness", "control", "destination"):
        pack.add_argument(key, type=Path)
    recv = sub.add_parser("unpack")
    recv.add_argument("file", type=Path)
    recv.add_argument("expected")
    recv.add_argument("destination", type=Path)
    args = parser.parse_args()
    if args.op == "pack":
        files = bundle(args.periods, args.observations, args.witness, args.control)
        data = write_zip(files)
        read_zip(data, digest(data))
        save_new(args.destination, data)
    else:
        data = bytes_of(args.file, MAX)
        files = read_zip(data, args.expected)
        materialize(files, args.destination)
    print(json.dumps(description(data, files), indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        raise SystemExit("INCOMPLETE data transport: " + type(error).__name__) from None
