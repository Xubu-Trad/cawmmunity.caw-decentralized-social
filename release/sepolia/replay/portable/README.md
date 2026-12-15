# Recover account evidence without the original provider

**PREPARATION · read only · historical Sepolia and local funded fixtures · public CAW deployment blocked**

[Why this is part of CAW](INTERVIEW.md) · [Community reader](../../../../sites/agency/) · [Parent recovery package](../recovery/) · [Release criteria](../../review/stages.md)

If your sponsor disappears, keep your original intent, a separately authenticated beacon root and the complete public block capture. The collector can ask a different node for the storage evidence. If you already have a completed archive, use **verify** and leave the network disconnected. Never resend a payment based on a missing result.

## What works today

* **Beacon control.** A historical Sepolia exercise against the beacon roots contract. Rebuild both proofs from the execution witness without RPC, or explicitly select one to four RPC origins. Both modes check the same timestamp and root slots before and after execution.
* **Funded CAW.** A producer for the ordered `funded-reads.json` consumed by the frozen [offline reader](../recovery/recover.mjs). It needs an independently reviewed deployment record, a saved funded digest and a complete archival RPC source. The deployed CAW path has **not** run. Local tests cover ten disposable signed calls with synthetic canonical tries. The beacon helper does not reconstruct arbitrary CAW state.
* **Neither path authorizes anything.** The starting root, release review, ongoing availability and present ownership are separate questions. Do not grant access from an old result.

## Reproduce the public control

Start at the repository root on Linux with LF files, Node 24.20.0, Go 1.27.5, the pinned Geth module and the [parent dependencies](../recovery/README.md#check-the-review-package). Install the three sets of locked packages and populate the Go module cache before going offline. Check the revision and digests through a separate channel.

~~~sh
set -eu
r=release/sepolia/replay
b=$r/portable
node "$r/recovery/package.mjs"
sha256sum -c "$b/SHA256SUMS"
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
out=$(mktemp -d)
root=0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990
~~~

The example root is a reproducibility input. It does not independently establish the correct checkpoint. For the first run either set `src` to an existing block 12,333,044 directory or run this **online** acquisition. The parent sample contacts PublicNode and ethPandaOps and can fail if the historical witness is no longer served.

~~~sh
src="$out/block"
node "$r/recovery/sample.mjs" acquire "$root" "$src"
~~~

The following runs offline. The four inputs are `finality.json`, `block.json`, `receipts.json` and `witness.json`. A copied proof file is ignored during reconstruction. Keep the new output directory separate from the input.

~~~sh
node "$b/archive.mjs" rebuild beacon "$root" "$src" "$out/rebuilt"
node "$b/archive.mjs" verify beacon "$root" "$out/rebuilt"
~~~

For block 12,333,044 expect 117 receipts, timestamp 1797117024 changing to 1797215316 in the selected ring slot and both proofs accepted. The original [12,332,195 sample](../recovery/README.md#regression-tests) can also be used. It has 105 receipts and a different slot. Check the [handoff](HANDOFF.md) for the fingerprints.

### Optional comparison with an external node

Use only origins you chose. Every selected operator may observe the connecting address, requested blocks, contracts, account identifiers, slots and timing. No network request is needed for **rebuild** or **verify**. The following example is **online** and tries the second origin only if the first cannot complete all the checks.

~~~sh
node "$b/archive.mjs" collect beacon "$root" "$src" "$out/node" \
  https://ethereum-sepolia-rpc.publicnode.com https://rpc.sepolia.ethpandaops.io
node "$b/archive.mjs" verify beacon "$root" "$out/node"
~~~

Agreement between two services proves nothing by itself. A different byte encoding can still be valid. Check both results against the authenticated before and after state roots. A provider failure is recorded only by attempt number. A failed run returns INCOMPLETE without echoing account details, signatures, errors from remote systems or purported balances.

## Funded workflow after review and deployment

Do not use a record, digest or starting checkpoint suggested by an archive. `record` is the path to a separately reviewed deployment record. `lookup` is a private file containing just the original three fields described in [the parent guide](../recovery/README.md#search-your-own-copies-offline). Its `deploymentSha256` covers the exact record bytes. `archiveNode` is a keyless origin selected by the user. A self-operated loopback node such as `http://127.0.0.1:8545` needs historical state for both hashes. Do not include credentials, paths or query strings.

~~~sh
node "$b/archive.mjs" collect funded "$root" "$src" "$record" "$out/funded" "$archiveNode" < "$lookup"
node "$b/archive.mjs" verify funded "$root" "$out/funded" "$record" < "$lookup"
node "$r/recovery/recover.mjs" "$root" --deployment "$record" "$out/funded" < "$lookup"
~~~

The CLI selects a single signed call by the retained authorization and verifies light-client finality and complete block execution **before** making storage requests. Only the verifier generates requests. It permits contract code, at most eight storage keys per proof and six specific public getters, all at canonical block hashes. A partial result is discarded before changing providers. Requests with identical parameters are reused only within one attempt. Transcript order follows request order, including concurrent getters. The bytes must survive a second offline pass. The funded path must also pass the unchanged recovery reader from #75 before it publishes a copy. Neither deployment records nor lookups are copied into the output. An archive can still identify people. Store it privately.

A transfer summary reports credit including pending rewards plus principal as the total. Direct and staking counters are history. They are never added again. The summary contains account and transaction identifiers but omits the post body and saved digest. Treat terminal output as sensitive. There is no signing, automatic retry of a transaction, general RPC forwarding or model inference.

### Limits

Only the [parent replay profile](../FINALIZED.md) is supported. One block, at most 4,096 transactions, two committee changes, 512 transcript entries and 1 MiB per transcript. Input caps in MiB are 1 for finality, 12 for the block, 20 for receipts and 64 for the witness. The record is capped at 32 KiB, the lookup at 1 KiB. Origins must be canonical HTTPS or explicit-port loopback HTTP. Individual RPC reads have an 18 second timeout and 1 MiB cap. New requests stop after 120 seconds per source. Closed, pruned or incomplete sources can prevent recovery. An ambiguous block with multiple relevant actions still fails. No public claim covers encrypted messages, media permanence or authorization today.

## Local controls

Use the [disposable continuity exercise](../recovery/README.md#regression-tests) with Anvil 1.5.1 and freshly generated `CAW_RECOVERY_DATA`. Set `CAW_CAPTURE` to the earlier 12,332,195 fixture including its storage tape, and `CAW_PORTABLE_BLOCK` to the 12,333,044 capture. The funded test helper uses the pinned Geth trie implementation to synthesize canonical roots for just the observed words. Explicit zero storage from unmodified Anvil is required to fail the strict path. No production command imports these fixtures.

~~~sh
export CAW_PORTABLE_BLOCK="$src"
node --test --test-concurrency=1 "$b"/*.test.mjs
node --test --test-concurrency=1 "$r/recovery"/*.test.mjs
(cd "$r/geth" && go test -count=1 -mod=readonly .)
~~~

Record the revision, source of the independently chosen root, skipped steps, failures and any disagreement. Do not publish private account captures or user identifiers.
