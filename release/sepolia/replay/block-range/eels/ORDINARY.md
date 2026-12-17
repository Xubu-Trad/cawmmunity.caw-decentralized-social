# Recover a funded trial from ordinary archive responses with Python

A reader can start with ordinary full blocks and four account proofs, then recover the name **after the archive and the original application are offline**. No running builder, application export, transaction receipt feed, Go program, post index, wallet, signing operation or expected account value enters the reconstruction. The proof addresses come from the creation transactions.

**Independent operation is still open.** Both measured local trials were retained by one operator. A separately administered archive holding the matching blocks and proofs and an independently authenticated end hash are still required. Public Sepolia does not contain these local histories. This experiment is for the locked local Cancun profile only. Never send these records to the public chain.

If a reader cannot hold any signed transaction bodies, [the storage-only route](../state/README.md) tests a narrower claim from the output of a holder's full replay. Its public example requires only Node and invented test records. A holder still needs a matching history to prepare new proven points.

## What a second operator needs

1. Obtain the end height and block hash by a route independent of the archive. Record how, who controlled each source and when the developer and the original services were unavailable. The command cannot prove provenance. Starting with the repository's example hashes only repeats a chosen history.
2. Retain ordinary full `eth_getBlockByNumber` results with transactions enabled, from 1 through the selected tip. Different holders may supply separate, overlapping or out-of-order ranges. No names, contract labels, slot lists, transaction hashes or expected values are supplied as search hints. The block bodies themselves contain public trial data, including signed transactions. **Keep the inputs private.**
3. Reconstruct the request offline. A holder with the end state can use `eth_getProof(address, [], height)` for each of the four locally derived addresses. A hash selector for that same header also works on a supporting provider. The verifier checks the responses against the pinned block's root. Different sources may each provide a subset.
4. Disconnect. Re-run from the retained records. Change the selected name without contacting any service. If comparing with the two published experiments, examine the expected results only after measuring. Return only the revision, tool versions, how the archive and tip were obtained, aggregate digests, skipped checks and the first missing input. Omit raw records, private report contents and credentials.

Each input file has one compact JSON object per line, UTF-8 with LF or CRLF. The value may be a bare result object or a successful JSON-RPC 2.0 response. Each proof includes one account path and an empty storage list. Do not send receipts or the surrounding request, authentication details, failed responses or unrelated application data. Keep each response on one line. [The directory route](../parts/README.md) remains available for existing separate-file collections.

## Run

Use Linux and the [pinned Python environment and Ethereum execution sources](../../diverse/eels/README.md). Start at the repository root. Prepare trusted code separately from untrusted data. Set `CAW_EELS_PYTHON` to the interpreter and `CAW_EELS_SOURCE` to the execution specification's verified source directory. The following tests use no trial data or network.

~~~bash
set -eu
umask 077
dir=release/sepolia/replay/block-range/eels
lock=release/sepolia/funded-build.json
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv.pop(0);runpy.run_path(sys.argv[0],run_name="__main__")'
reader() {
  "$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$@"
}
reader "$dir/test_independent.py"
reader "$dir/test_ordinary.py"
out=$(mktemp -d)
~~~

Example for the held 170-block trials. Set `TIP` separately. Set `EARLY`, `LATE` and `PATHS` to private file paths. The plan needs only the block files. It returns an **unexecuted** request. A successful plan alone verifies no user balance.

~~~bash
reader "$dir/ordinary.py" plan "$lock" 170 "$TIP" - "$LATE" "$EARLY" > "$out/request.json"
# A holder returns the four end proofs. Disconnect all sources.
at=7,13,17,19,20,25,97,98,99,169
reader "$dir/ordinary.py" report "$lock" 170 "$TIP" "$at" "$PATHS" "$EARLY" "$LATE" > "$out/measured.json"
# Local only. This sample name is synthetic. Supply one trial name on stdin.
printf '%s\n' nightjar | reader "$dir/ordinary.py" name "$lock" 170 "$TIP" 19,20,97 \
  "$LATE" "$PATHS" "$EARLY" > "$out/private-transfer.json"
~~~

A dash in the height-list position selects the end only. Earlier heights must be distinct, increasing and in range. A name unregistered at the end is refused. A name absent at an earlier selection is `null`, never a synthetic zero balance. Keep the detailed output private. A replay does not restore a lost credential or demonstrate control of a name.

[The input controls](check_ordinary.py) require exactly one copy of each block and path. They deliberately corrupt or withhold records, then check valid replacements against the original byte streams. [The transfer comparison](check_transfer.py) re-executes the input and checks all 11 views against the selected two-engine reference. It also checks the original author and each category across the observed owner change. It does not accept a precomputed private report. This comparison is specific to the two recorded histories. Use the normal report for a new history.

~~~bash
expected=first  # second for history B
reader "$dir/check_ordinary.py" "$lock" 170 "$TIP" "$EARLY" "$LATE" "$PATHS"
printf '%s\n' nightjar | reader "$dir/check_transfer.py" "$dir/results/$expected.json" \
  "$lock" 170 "$TIP" "$at" "$LATE" "$EARLY" "$PATHS"
~~~

## Results on 17 December UTC

| Check | [A](results/ordinary-first.json) | [B](results/ordinary-second.json) |
| --- | ---: | ---: |
| Blocks, transactions, reverts | 170, 29, 2 | 170, 29, 2 |
| Account views equal to the two-engine reference | 11/11 | 11/11 |
| Direct contract paths at the tip | 4 | 4 |
| Missing or altered inputs refused | 20 | 20 |
| Replacement tests restoring identical inputs | 8 | 8 |

We served existing histories as ordinary JSON, stopped the sources and read only the retained files. The earlier data export used Geth. The [Python reader](ordinary.py) does its own header encoding, sender recovery, transaction trie reconstruction, proof decoding and [EELS execution](independent.py). It never reads Geth's result to choose a branch. The separate comparison opens the reference after replay.

At 19 → 20 the holder changed on the same token and the epoch moved from 1 to 2. All five tested fields were positive and unchanged across the transfer. Credit includes pending value. Rewards also includes pending. These fields overlap and must not be summed. The original writer and post remained identifiable at 97. The aggregate reports omit names, addresses, bodies and private file locations.

## Bounds and failure

A valid copy can replace an invalid block or path. A broken JSON stream, invalid envelope, invalid range or input budget failure stops the whole run. Isolate that source before retrying. Missing valid records are reported by block height walking backward from the tip or by locally derived proof position. Recheck that record with another holder. Never accept a shortened chain, silent fork choice or a zero balance in place of a proof.

The limits are 64 files, 32 MiB per file, 64 MiB total, 8,704 records up to 1 MiB each, 16 candidates at a height, 64 proof candidates, 4,096 blocks and 16 MiB of assembled bodies. The trial admits only type 2 transactions with empty access lists under this creation and genesis profile. Contract execution uses synthetic native gas headroom. Only terminal contract paths are directly proven, including the trial's touched-zero storage representation. Earlier snapshots are derived by execution. Zero-omitting storage roots are internal comparisons. The full world state, independent custody, key recovery, recent public finality and release authorization remain outside this result. The [Geth route](../ORDINARY.md) retains the separate native signature check.
