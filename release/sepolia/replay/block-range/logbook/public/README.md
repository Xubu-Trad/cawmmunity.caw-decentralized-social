# Two public archives, one historical receipt root

The [17 December 2026 UTC result](observed.json) concerns [Ethereum Sepolia block 12,352,904](https://eth-sepolia.blockscout.com/block/12352904). It exercises the same receipt trie and candidate replacement logic as the [local recovery path](../ACQUIRE.md). It has its own fork rules. This is an unrelated public block, with no funded Community.CAW claim.

* The [earlier checkpoint run](../../../corroborate/RESTART.md) supplied the header hash and state root before the new requests. Reopening the saved proof file under its earlier digest confirmed four system paths and six storage values under that root. That covers historical block hashes and beacon roots only.
* PublicNode and Tenderly each returned a hash-only header and 154 receipts including 14 reverts and 426 logs. [JavaScript](../receipts.mjs) and [Geth](check.go) reconstructed the same header and receipt root. One log was 19,200 bytes. We changed the receipt type at index 128 in a local copy. It failed and the other response restored the result in both directions. No provider is accused of serving incorrect data.
* Fresh historical account requests were a separate check. Both endpoints returned no usable proof for the comparison profile at this height. The ethPandaOps header request and a later proof request returned HTTP 503. The retained system records cannot fill a missing profile path. An RPC that supplies receipts can still lack historical state.

## Why the totals differ

The final cumulative receipt gas was 170,552,673 and the block header recorded 107,130,600. [The pinned Geth gas pool](https://github.com/ethereum/go-ethereum/blob/v1.17.11/core/gaspool.go) tracks receipt charges separately from the larger of the cumulative execution and state resource totals on Amsterdam. See [EIP-8037](https://eips.ethereum.org/EIPS/eip-8037) and [typed receipts](https://eips.ethereum.org/EIPS/eip-2718). The receipt root authenticates the cumulative values. Neither number alone gives the resource split. This check does not replay execution or predict inclusion.

The public reader verifies the full Amsterdam header, checks ordered indices, [receipt encoding](https://github.com/ethereum/go-ethereum/blob/v1.17.11/core/types/receipt.go), event positions and blooms, and requires the exact root. It accepts up to 512 receipts within the 1 MiB input limit. No typed receipt, extended size limit or change to the cumulative gas rule carries over into the local Cancun trial. Its maximum remains 128. [Python test vectors](roots.py) exercise both sides of the longer trie keys at indices 128 and 256.

## Reproduce

Use the repository's existing Go module cache, Node 24 and the versions pinned in [the Go module](../../../geth/go.mod). Keep the observer and corroboration files from the same revision. The explicit online mode reads only chain identity, the fixed header and the complete receipt set. It sends no local files, account names or secrets. The later offline run needs only the saved replies, trusted local program and retained files. A provider outage must produce an incomplete result.

~~~bash
set -eu
umask 077
out=$(mktemp -d)
r=release/sepolia/replay
d=$r/block-range/logbook
export GOMAXPROCS=2 GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(cd "$r/geth" && go build -mod=readonly -o "$out/receipts" ../block-range/logbook/public/check.go)
node "$d/public/check.mjs" online "$out/records" "$out/receipts" > "$out/first.json"
cmp "$out/first.json" "$d/public/observed.json"
node "$d/public/check.mjs" offline "$out/records" "$out/receipts" > "$out/again.json"
cmp "$out/first.json" "$out/again.json"
~~~

To rebuild the independent vectors using [the pinned Python setup](../../eels/ORDINARY.md#run), run `reader "$d/public/roots.py" > "$out/roots.json"` and compare with [roots.json](roots.json). The JS tests use the saved vectors and need no network or Python.

A caller trusting only files from this checkout has repeated a historical result under supplied pins. Independently authenticating an initial checkpoint, obtaining a complete trial archive from outside its original administration and operating a public protocol remain separate tasks.
