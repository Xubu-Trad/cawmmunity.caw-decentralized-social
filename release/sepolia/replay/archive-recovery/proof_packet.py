"""Transport a partial or complete set of ordinary historical proof responses.

Use a fresh destination. A separately received hash binds bytes only.
The receiver derives the requests again from the two block bodies.
"""
import argparse
from collections import Counter
import io
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import zipfile

import packet

prior = packet.prior
require = prior.require
BOUND = 24 * 1024**2
KEY = re.compile(r"(?:proof-[0-9]{1,3}-[0-9]{1,5}|(?:sibling|code)-0x[a-f0-9]{64})\.json")
MAXIMUM = {"12332195": {"proof": 362, "code": 169, "sibling": 3},
           "12333044": {"proof": 427, "code": 206, "sibling": 4}}


def collect(block, folder):
    require(block in MAXIMUM and folder.is_dir() and
            folder.absolute() == folder.resolve(), "different folder")
    result, size = {}, 0
    # Exclude origin labels, receipts, payloads, logs and credentials. The
    # receiver must already have or independently obtain the selected bodies.
    for path in sorted(folder.iterdir()):
        if not KEY.fullmatch(path.name):
            continue
        data = prior.bytes_of(path, packet.MiB)
        size += len(data)
        require(size < BOUND and len(result) < sum(MAXIMUM[block].values()), "limit")
        result[block + "/" + path.name] = data
    return result


def verify(raw, digest):
    require(0 < len(raw) <= BOUND and prior.digest(raw) == digest, "packet digest")
    records, counts, block = {}, Counter(), None
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        items = z.infolist()
        require(2 <= len(items) <= 1 + max(sum(v.values()) for v in MAXIMUM.values()), "entry limit")
        require(sum(row.file_size for row in items) <= BOUND, "byte limit")
        for item in items:
            k = item.orig_filename
            require(k == item.filename and k not in records and not item.flag_bits and
                    not item.extra and stat.S_ISREG(item.external_attr >> 16) and
                    item.compress_type == zipfile.ZIP_STORED and
                    item.compress_size == item.file_size and 0 < item.file_size <= packet.MiB, "entry")
            if k == "SHA256SUMS":
                require(item.file_size <= 128 * 1024, "index size")
            else:
                prefix, _, key = k.partition("/")
                block = block or prefix
                require(prefix == block and prefix in MAXIMUM and KEY.fullmatch(key), "record")
                category = key.split("-", 1)[0]
                counts[category] += 1
                require(counts[category] <= MAXIMUM[prefix][category], "category count")
            records[k] = z.read(item)
    require(block and records.pop("SHA256SUMS", None) == prior.index(records), "index")
    require(prior.write_zip(records) == raw, "canonical packet")
    return records, block, dict(counts)


def receive(raw, expected, target):
    records, block, counts = verify(raw, expected)
    require(target.resolve() == target.absolute() and not os.path.lexists(target), "new directory")
    with tempfile.TemporaryDirectory(dir=target.parent) as scratch:
        root = Path(scratch) / "proofs"
        (root / block).mkdir(parents=True, mode=0o700)
        for name, data in records.items():
            prior.save_new(root / name, data)
        prior.save_new(root / "SHA256SUMS", prior.index(records))
        require(not os.path.lexists(target), "changed destination")
        root.rename(target)
    return block, counts


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="action", required=True)
    make = sub.add_parser("pack")
    make.add_argument("block", choices=list(MAXIMUM))
    make.add_argument("directory", type=Path)
    make.add_argument("archive", type=Path)
    get = sub.add_parser("unpack")
    get.add_argument("archive", type=Path)
    get.add_argument("expected_sha256")
    get.add_argument("new_directory", type=Path)
    args = p.parse_args()
    os.umask(0o077)
    if args.action == "pack":
        data = prior.write_zip(collect(args.block, args.directory))
        _, block, counts = verify(data, prior.digest(data))
        prior.save_new(args.archive, data)
    else:
        data = prior.bytes_of(args.archive, BOUND)
        block, counts = receive(data, args.expected_sha256, args.new_directory)
    print(json.dumps(dict(scope="PROOF_TRANSPORT_ONLY", block=int(block), files=counts,
                          bytes=len(data), sha256=prior.digest(data),
                          initialTrustEstablished=False, executionVerified=False,
                          sourceAttributionVerified=False, independentlyOperated=False), indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as failure:
        raise SystemExit("INCOMPLETE proof transport: " + type(failure).__name__) from None
