"""Bounded transport for the seven-point historical control.

Use python -I. Fixed JSON names only. The trust policy, reader code and
expected ZIP digest are supplied separately by the receiving operator.
"""
import argparse
import io
import os
from pathlib import Path
import re
import stat
import struct
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "operator"))
from packet import MAX, MEMBER, bytes_of, digest, index, require, write_zip  # noqa: E402

# These names identify the 20 December control, not a mutable 'latest' file.
NAMES = {
    "point1": "reference-lineage/checkpoint",
    "point2": "reference-advance/next",
    "point3": "reference-window/current",
    "point4": "reference-restart/fresh",
    "point5": "reference-replacement/new",
    "point6": "reference-gap/gap",
    "point7": "reference-gap/paired",
}
EXTRA = (1132, 1142, 1162, 1172, 1372, 1382, 1392, 1402, 1412, 1422, 1432)
SECONDARY = ("base", *(str(i) for i in range(1102, 1440, 10) if i != 1372))
HEIGHTS = (12342872, 12373674)


def layout():
    """Map output names to a reviewed folder key and a fixed relative input."""
    paths = {}
    for short, source in NAMES.items():
        for part in ("pki/link.json", "pki/external.json", "pki/receipt.json", "witness.json"):
            if short == "point6" and part == "pki/link.json":
                continue
            name = part if short == "point1" else "checkpoint/" + part
            paths[f"{short}/{name}"] = ("reference", f"{source}/{name}")
        if short != "point1":
            paths[short + "/choice.json"] = ("reference", source + "/choice.json")
        if short in ("point3", "point4", "point5", "point7"):
            paths[short + "/window.json"] = ("reference", source + "/window.json")
    paths["alternative.json"] = ("reference", "reference-gap/thirdweb.json")
    for n in SECONDARY:
        paths[f"secondary/{n}.json"] = ("secondary", f"{n}.json")
    for n in EXTRA:
        paths[f"supplement/{n}.json"] = ("supplement", f"{n}.json")
    paths["body/block.json"] = ("body", "block.json")
    paths["receipts/receipts.json"] = ("receipts", "receipts.json")
    for h in HEIGHTS:
        paths[f"paths/path-{h}.json"] = ("paths", f"path-{h}.json")
        paths[f"accounts/accounts-{h}.json"] = ("accounts", f"accounts-{h}.json")
    return paths


def unpack(content, pin):
    require(len(content) <= MAX and digest(content) == pin, "transport fingerprint")
    allowed = set(layout()) | {"SHA256SUMS"}
    # Bound central-directory size/count before allocating ZIP entries.
    require(len(content) >= 22, "short archive")
    magic, disk, first, n, count, size, offset, comment = struct.unpack(
        "<4s4H2IH", content[-22:])
    require(magic == b"PK\x05\x06" and disk == first == comment == 0
            and n == count == len(allowed) and size <= 4096 * n
            and offset + size + 22 == len(content), "directory bounds")
    files = {}
    with zipfile.ZipFile(io.BytesIO(content)) as z:
        require(len(z.infolist()) == n, "count")
        for item in z.infolist():
            name = item.filename
            require(name == item.orig_filename and name in allowed and name not in files,
                    "member names")
            require(not item.extra and not item.flag_bits and not item.comment
                    and stat.S_ISREG(item.external_attr >> 16)
                    and item.compress_type == zipfile.ZIP_STORED
                    and item.compress_size == item.file_size and 0 < item.file_size <= MEMBER,
                    "member format")
            files[name] = z.read(item)
    require(set(files) == allowed, "coverage")
    manifest = files.pop("SHA256SUMS")
    require(index(files) == manifest and write_zip(files) == content, "noncanonical input")
    return files


def store(target, raw):
    with target.open("xb") as f:
        f.write(raw)
        f.flush()
        os.fsync(f.fileno())


def pack(paths):
    files = {}
    total = 0
    for name, (source, relative) in layout().items():
        data = bytes_of(paths[source] / relative)
        total += len(data)
        require(total <= MAX, "bound")
        files[name] = data
    content = write_zip(files)
    require(unpack(content, digest(content)) == files, "round trip")
    return content


def restore(content, expected, out):
    files = unpack(content, expected)
    require(out.resolve() == out.absolute() and not os.path.lexists(out), "new directory required")
    with tempfile.TemporaryDirectory(dir=out.parent) as t:
        base = Path(t) / "public"
        for name in layout():
            path = base / name
            path.parent.mkdir(parents=True, exist_ok=True)
            store(path, files[name])
        store(base / "SHA256SUMS", index(files))
        require(not os.path.lexists(out), "changed destination")
        base.rename(out)


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    action = parser.add_subparsers(dest="mode", required=True)
    sender = action.add_parser("pack")
    for name in ("secondary", "supplement", "body", "receipts", "paths", "accounts", "output"):
        sender.add_argument(name, type=Path)
    reader = action.add_parser("open")
    reader.add_argument("input", type=Path)
    reader.add_argument("expected")
    reader.add_argument("destination", type=Path)
    args = parser.parse_args()
    if args.mode == "pack":
        require(args.output.resolve() == args.output.absolute(), "output location")
        content = pack({**vars(args), "reference": HERE})
        store(args.output, content)
    else:
        require(re.fullmatch("[0-9a-f]{64}", args.expected), "outside fingerprint required")
        content = bytes_of(args.input, MAX)
        restore(content, args.expected, args.destination)
    print("TRANSPORT ONLY", digest(content), len(content), len(layout()), "JSON records")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, zipfile.BadZipFile, RuntimeError, struct.error):
        sys.exit("INCOMPLETE. Check the separate pin, fixed record set, and empty destination.")
