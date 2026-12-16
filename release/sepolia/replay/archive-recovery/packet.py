"""Deterministic public data for both historical controls. Never run packet content."""
import argparse
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import tempfile
import zipfile

BASE = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("prior_packet", BASE.parent / "operator/packet.py")
prior = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(prior)
require, sha, read = prior.require, prior.digest, prior.bytes_of
PINS = {12332195: (5448152, "d950a4d19cc2cab5caa9472d6015cbd444b271d67e11fcd8acc7332d91461f10"),
        12333044: (7413880, "e1d5402f20b7442073710360da1872a84a5df599da57289e693a8dd2b5ca4938")}
MiB = 1024**2


def schema():
    result = {"periods/" + k: (MiB, v) for k, v in prior.period_list().items()}
    result["control.ssz"] = (4 * MiB, prior.CONTROL)
    result["supplement.json"] = (MiB, None)
    for height, reference in PINS.items():
        result[f"witness/{height}/external.json"] = reference
        for key in ("chain", "header", "payload", "parent"):
            result[f"blocks/{height}/{key}.json"] = (MiB, None)
    for group, names in prior.ROWS.items():
        for service in prior.RECORDS:
            for part in [*names.split(), "observation"]:
                result[f"{group}/{service}/{part}.json"] = (4 * MiB, None)
    return result


NEIGHBORS = {
    9109078: "f843339bca68ea76991199ac347e264ae952098e22959da56e55cea7bb8ece32",
    8608755: "fd785aee1855ff9a58cc6b53a2a87c47ccc973b83af1f324902e18337f140194",
}


def core_schema():
    return {k: v for k, v in schema().items() if k.startswith(("blocks/", "periods/"))}


def entries_for(profile):
    if profile == "core":
        return core_schema()
    if profile == "batch":
        files = entries_for("archive")
        del files["supplement.json"]
        files["neighbor.json"] = (10 * MiB, None)
        return files
    if profile == "archive":
        return {k: v for k, v in schema().items()
                if k == "supplement.json" or k.startswith(("blocks/", "witness/", "periods/"))}
    require(profile == "operator", "unknown packet")
    return schema()


def check(files, profile="operator"):
    entries = entries_for(profile)
    require(set(files) <= set(entries) and sum(map(len, files.values())) < prior.MAX, "unexpected data")
    for name, (bound, pin) in entries.items():
        if name not in files:
            require(name.startswith("observations/"), "missing " + name)
            continue
        body = files[name]
        require(0 < len(body) <= bound, "entry size")
        if pin:
            require(sha(body) == pin, "wrong locked data")
    if profile == "batch":
        body = files["neighbor.json"]
        require(sha(body) == NEIGHBORS.get(len(body)), "wrong neighbor")
    if profile != "operator":
        return files
    # Only a recorded failure can excuse a missing raw observation. No source
    # may disappear and then be counted as a complete source.
    for group, names in prior.ROWS.items():
        for service in prior.RECORDS:
            prefix = f"{group}/{service}/"
            meta = json.loads(files[prefix + "observation.json"])
            require(meta["source"] == service and set(meta["results"]) == set(names.split()), "plan")
            for key, row in meta["results"].items():
                result = files.get(prefix + key + ".json")
                if "sha256" in row:
                    require(result and sha(result) == row["sha256"] and len(result) == row["bytes"], "response")
                else:
                    require(result is None and key in ("pair", "link", "before", "after") and
                            any(k in row for k in ("rpcError", "http", "failure", "null")), "undocumented gap")
    return files


def collect(profile, args):
    roots = dict(blocks=args.bodies, periods=args.periods)
    files = {}
    if profile != "core":
        roots["witness"] = args.witness
        if profile == "batch":
            files["neighbor.json"] = read(args.neighbor, 10 * MiB)
        else:
            files["supplement.json"] = read(args.supplement, MiB)
    if profile == "operator":
        roots["observations"] = args.observations
        files["control.ssz"] = read(args.control)
    for name, (limit, _) in entries_for(profile).items():
        if name in files:
            continue
        first, rest = name.split("/", 1)
        path = roots[first] / rest
        if first == "observations" and not os.path.lexists(path):
            continue
        files[name] = read(path, limit)
        require(sum(map(len, files.values())) < prior.MAX, "too much input")
    return check(files, profile)


def verify(data, expected, profile="operator"):
    require(len(data) <= prior.MAX and sha(data) == expected, "different transport")
    entries = entries_for(profile)
    schema_max = {k: v[0] for k, v in entries.items()}
    schema_max["SHA256SUMS"] = 32 * 1024
    files = {}
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        require(0 < len(entries) <= len(schema_max) and sum(x.file_size for x in entries) < prior.MAX, "limits")
        for item in entries:
            key = item.filename
            require(item.orig_filename == key and key in schema_max and key not in files, "unexpected entry")
            require(not item.flag_bits and not item.extra and item.compress_type == zipfile.ZIP_STORED
                    and item.compress_size == item.file_size and 0 < item.file_size <= schema_max[key]
                    and stat.S_ISREG(item.external_attr >> 16), "invalid entry")
            files[key] = archive.read(item)
    require(files.pop("SHA256SUMS") == prior.index(files) and prior.write_zip(files) == data, "canonical")
    return check(files, profile)


def materialize(files, destination, profile="operator"):
    check(files, profile)
    require(destination.resolve() == destination.absolute() and not os.path.lexists(destination), "new directory")
    with tempfile.TemporaryDirectory(dir=destination.parent) as folder:
        base = Path(folder) / "store"
        for key, data in files.items():
            f = base / key
            f.parent.mkdir(parents=True, exist_ok=True)
            prior.save_new(f, data)
        prior.save_new(base / "SHA256SUMS", prior.index(files))
        require(not os.path.lexists(destination), "destination changed")
        base.rename(destination)


def main():
    a = argparse.ArgumentParser(description=__doc__)
    actions = a.add_subparsers(dest="action", required=True)
    for profile, suffix, fields in (
        ("operator", "", "bodies witness supplement periods observations control"),
        ("core", "-core", "bodies periods"),
        ("archive", "-archive", "bodies witness supplement periods"),
        ("batch", "-batch", "bodies witness neighbor periods"),
    ):
        for action, names in (("pack", fields + " output"), ("unpack", "packet sha256 destination")):
            parser = actions.add_parser(action + suffix)
            parser.set_defaults(profile=profile)
            for key in names.split():
                parser.add_argument(key, type=str if key == "sha256" else Path)
    args = a.parse_args()
    os.umask(0o077)
    profile = args.profile
    if args.action.startswith("pack"):
        files = collect(profile, args)
        raw = prior.write_zip(files)
        verify(raw, sha(raw), profile)
        prior.save_new(args.output, raw)
    else:
        raw = read(args.packet, prior.MAX)
        files = verify(raw, args.sha256, profile)
        materialize(files, args.destination, profile)
    prefix = "" if profile == "operator" else profile.upper() + "_"
    print(json.dumps(dict(sha256=sha(raw), size=len(raw), records=len(files),
                          indexSha256=sha(prior.index(files)), scope=prefix + "TRANSPORT_ONLY",
                          trusted=False, independentlyOperated=False, executionVerified=False), indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as failure:
        raise SystemExit("INCOMPLETE historical packet: " + type(failure).__name__) from None
