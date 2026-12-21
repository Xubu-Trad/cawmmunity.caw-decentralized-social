"""One of two offline transports for the published #7 local rehearsal.

Fixed 600-byte packets only. Stdout goes to the local execution harness.
Stderr is a separate response to the sender. No network, file or key input.
"""
from hashlib import sha256
import os
import sys

CASES = {
    "31ab8d1ccb1ed2b50f18348bad598e0603cf31885acac52a5e9057dcce9a4d09": (
        "f79162575a7de2178f90197ad843ca02069d4bd55b46d890d345ec3aa8a50306",
        b"0x2a9f38f6ac21e004c2cd2dcbd1158a76878df32d5be6fec54bd639d3fa9a6f5b"),
    "13c27dee4f0f69c413a1e5344ede3c85c0464c8434775bd4db165fad44fa1835": (
        "10367358cb7a40f4ed2f14c1f5361d6a3dd3e03762c7b4824f24ebb23c2d0f06",
        b"0xa7ed2b80d93aa4c2111cdb6678782d8dc382ab87c4dd83cf36119029a609b269"),
}


def carry(mode, review):
    if mode not in ("pass", "silent", "lost", "refuse", "empty") or review not in CASES:
        return 2
    if mode == "refuse":
        return 20
    packet = sys.stdin.buffer.read(601)
    digest, txid = CASES[review]
    if len(packet) != 600 or sha256(packet).hexdigest() != digest:
        return 2
    if mode == "silent":
        return 21
    if mode != "empty":
        if os.write(1, packet) != len(packet):
            return 2
    if mode == "lost":
        return 22
    return 0 if os.write(2, txid) == len(txid) else 2


if __name__ == "__main__":
    sys.exit(carry(*sys.argv[1:]) if len(sys.argv) == 3 else 2)
