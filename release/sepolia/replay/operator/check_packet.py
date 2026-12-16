"""Transport controls with real public data, no acquisition or execution."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from packet import bytes_of, digest, read_zip, write_zip, validated, materialize, MAX, require


def check(path, expected):
    raw = bytes_of(path, MAX)
    source = read_zip(raw, expected)
    rejected = []

    def refused(reason, run):
        try:
            run()
        except (ValueError, KeyError, OSError):
            rejected.append(reason)
            return
        raise ValueError("unexpected pass: " + reason)

    refused("different transport hash", lambda: read_zip(raw, "0" * 64))
    refused("changed archive", lambda: read_zip(raw[:-1], expected))
    refused("foreign trailer under new digest", lambda: read_zip(raw + b"!", digest(raw + b"!")))
    refused("unlisted entry", lambda: validated({**source, "tool": b"outside"}))
    refused("wrong section", lambda: validated({**source, "witness/base.json": b"{}"}))
    refused("unknown provider", lambda: validated({**source, "observations/other/parent.json": b"{}"}))
    refused("extra directory", lambda: validated({**source, "witness/extra/header.json": b"{}"}))
    refused("changed pinned control", lambda: validated({**source, "control.ssz": b"short"}))
    refused("changed period", lambda: validated({**source, "periods/base.json": b"{}"}))
    refused("missing header", lambda: validated({k: v for k, v in source.items() if k != "witness/header.json"}))
    refused("missing recorded result", lambda: validated({k: v for k, v in source.items()
                                                          if k != "observations/panda/receipts.json"}))
    refused("mismatched receipt response",
            lambda: validated({**source, "observations/thirdweb/receipts.json": b"{}"}))
    with TemporaryDirectory() as temp:
        base = Path(temp).resolve()
        refuse = base / "occupied"
        refuse.mkdir()
        (refuse / "keep").write_bytes(b"untouched")
        refused("occupied destination", lambda: materialize(source, refuse))
        require((refuse / "keep").read_bytes() == b"untouched", "destination changed")
    require(digest(write_zip(source)) == expected, "different repack")
    return {"scope": "TRANSPORT_CHECKS", "rejected": rejected, "controls": len(rejected),
            "repackIdentical": True, "executionVerified": False}


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("usage: check_packet.py MEDIA SHA256")
    print(json.dumps(check(Path(sys.argv[1]), sys.argv[2]), indent=2))
