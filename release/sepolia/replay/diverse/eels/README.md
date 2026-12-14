# Python execution-specs guest

This optional, offline reader runs the [Ethereum execution-specs Amsterdam guest](https://github.com/ethereum/execution-specs/blob/4721bbed3f58027479ff930ba09e8c2ef7fd669e/src/ethereum/forks/amsterdam/stateless.py) over the raw stateless input. The source revision matches the two Sepolia captures' declared [tests-zkevm@v21.0.7](https://github.com/ethereum/execution-specs/releases/tag/tests-zkevm%40v21.0.7). No RPC response, Geth output, expected hash or account lookup enters the guest.

## Prepare once while online

Run from the repository root using CPython 3.12 on x86-64 Linux with glibc 2.34 or later. The lock pins wheel hashes for this environment. Prepare a new private directory and use the checked source tree directly. The public PyPI ethereum-execution 2.20.0 distribution lacks this guest.

~~~sh
set -eu
umask 077
eels=$PWD/release/sepolia/replay/diverse/eels
work=$(mktemp -d)
rev=4721bbed3f58027479ff930ba09e8c2ef7fd669e
curl --proto '=https' --fail --max-time 120 --max-filesize 20000000 \
  "https://codeload.github.com/ethereum/execution-specs/tar.gz/$rev" -o "$work/eels.tar.gz"
echo "d31aa3ebdd826fabddd4890b24a4d20d9ddcf758fd816fd883d42514a59f1254  $work/eels.tar.gz" | sha256sum -c -
mkdir "$work/guest"
tar -xzf "$work/eels.tar.gz" --strip-components=1 -C "$work/guest" "execution-specs-$rev/src"
python3.12 -m venv "$work/env"
"$work/env/bin/python" -m pip install --disable-pip-version-check --require-hashes \
  --only-binary=:all: -r "$eels/requirements.lock"
"$work/env/bin/python" -m pip check
~~~

## Replay offline

Supply a binary input from the [archive rehearsal](../../onboard/README.md), including the initial two-byte schema identifier. Use a trusted private directory for the guest source, Python environment and result. Do not use optimized Python as the specification contains assertions.

~~~sh
PYTHONPATH="$work/guest/src" "$work/env/bin/python" -B -P "$eels/run.py" \
  < "$CAW_ONBOARD_INPUTS/stateless/12332195.ssz" > "$work/response.ssz"
test "$(wc -c < "$work/response.ssz")" -eq 43
od -An -v -tx1 "$work/response.ssz" | tr -d ' \n'
echo
~~~

The wrapper enforces a 16 MiB bound, canonical round-trip, Sepolia chain ID and [Amsterdam activation](https://github.com/ethereum/go-ethereum/blob/v1.17.11/params/chainspecs/sepolia.json) at Unix 1791294816. The caller must check the intended fork independently. Malformed input can exit nonzero without a response. A structured negative verdict is still 43 bytes. Reject either case.

Require all 43 bytes to match the independently derived request root (32 bytes), successful validation byte 01, little-endian chain ID 11155111 and little-endian schema 0x1501. Also check the payload against an authenticated header and the PoS finality evidence. The guest does not authenticate a checkpoint, authorize a transaction or verify user ownership.

| Sepolia block | Expected request root |
| --- | --- |
| 12332195 | `5a8e4afb5e0f212fbbb69e30b7befb20ee5213848cddb3dad0363061f953e79f` |
| 12333044 | `fce11d927f03e9c4471920cf61829a3c784f4431685bf5d10d936bc8b9c9226f` |

**Rejected control.** The earlier tests-zkevm@v21.0.5 returned success on both inputs, yet produced roots beginning with `be769af6` and `3a05fdef`. [The newer request type](https://github.com/ethereum/execution-specs/blob/4721bbed3f58027479ff930ba09e8c2ef7fd669e/src/ethereum/forks/amsterdam/execution_engine/types.py) uses a progressive container and a 4096-element limit for versioned hashes. The schema identifier alone did not distinguish those versions. Keep the exact revision pinned and reject a root mismatch even when execution reports success.
