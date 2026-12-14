# Start recovery from a separate Beacon API

**Historical Sepolia only.** We received a checkpoint directly from the Beacon API, saved it before asking any execution provider, and compared it with the existing execution-first path. Both readers agreed on slot **11,795,232** and a finalized descendant at execution block **12,337,963**. This does not demonstrate independent ownership of the underlying machines, an unaided trust bootstrap, or recovery of a funded public CAW name.

[Initial observation](record/first.json) · [Bundle](record/bundle.json) · [Verified checkpoint](report.json) · [Receipt and account comparison](replayed.json) · [Earlier execution-first run](../accounts/README.md)

## How to check the result

1. Use the [locked Linux environment](../accounts/README.md#repeat-the-measurement), including its JavaScript, Go, committee history and EELS/Ethrex setup. No wallet, CAW account, relay or credentials are involved. Keep a separate copy of your chosen slot, root, source names, key fingerprints and digests.
2. Reproduce the frozen comparison below. It checks freshness at the time of collection. These dated values are regression fixtures. A digest copied together with its input cannot establish trust.
3. For a new observation, choose a checkpoint and trusted sources independently of this repository and your archive. See [Ethereum's checkpoint trust model](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). Verify service identity and key fingerprints separately. The example transport pin was measured from a WebPKI connection. There is no claim of a separately witnessed provider key ceremony.

From the repository root with `CAW_ONBOARD_INPUTS`, `CAW_ETHREX`, `CAW_ETHREX_SHA256`, `CAW_EELS_SOURCE` and `CAW_EELS_PYTHON` set as in the preceding exercise, run under Bash.

~~~sh
set -eu
umask 077
p=release/sepolia/replay/beacon
c=release/sepolia/replay/accounts/operators.example.json
sha256sum -c "$p/SHA256SUMS"
export CAW_PERIODS="$CAW_ONBOARD_INPUTS/history"
cfg=2b7da3daeb7d88a62e0892862a12a49dbd959b66c6968a17322bda0e4d312e11
tls=a360235b352bfa335782cf6b1e12f4be5369fdf741828feb1f5c866af29db6d4
pin=af0868e7f0fbbef97d1c49e565ae93f2c4c17726a8427956b696673d49dbf3ed
slot=11795232
root=0x5537b40071270bc94a9f4a340617aa4e02205eb33c22f256f8879d6940cae3fd
args=("$c" "$cfg" "$tls" "$p/record" "$CAW_PERIODS" "$pin" "$slot" "$root")
node "$p/first.mjs" verify "${args[@]}"
node --test --test-concurrency=1 "$p/first.test.mjs"
ssz="$CAW_ONBOARD_INPUTS/stateless"
node "$p/replay.mjs" "$ssz" "$CAW_ONBOARD_INPUTS/stateless" "${args[@]}"
~~~

Supply separately acquired SSZ files by changing `ssz` to their absolute directory. Keep the authenticated finality inputs separate. The replay compares the same two witnesses against an additional recovery path. It reruns the engines and checks the previous measurements, including each order-sensitive receipt digest. The local Ethrex binary digest may differ across compilers and must match the binary the reader actually uses.

## Live comparison

The complete exercise distinguishes nine configured origins, including the separately acquired archive. Only the Beacon observation is new to this profile. The archive is read during replay, not consulted to pick the checkpoint. This bounded example has no discovery service, no implicit retry and no mutable registry. The caller may use the original [operator path](../receipts/README.md#enroll-from-separate-sources) without this additional transport dependency.

~~~sh
work=$(mktemp -d)
node "$p/first.mjs" --online "$operatorConfig" "$operatorDigest" "$independentBeaconKey" \
  "$work/observation" "$CAW_PERIODS"
~~~

`independentBeaconKey` denotes the lowercase SHA-256 of the public TLS key in DER SPKI format, never a private key. The fixed HTTPS host is [PublicNode's Sepolia Beacon API](https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/genesis). Check the pinned routes before opting in. The service can observe the requester, requested slots and timing. The client sends no wallet material or browsing identity. Readers can independently collect from a different implementation and compare their recorded checkpoint without granting this service any signing role.

- [Header validation](header.mjs) requires Sepolia genesis, finalized canonical headers and completed execution. It recomputes each [BeaconBlockHeader](https://github.com/ethereum/consensus-specs/blob/master/specs/phase0/beacon-chain.md#beaconblockheader) root by SHA-256 merkleization of two little-endian uint64 fields and three exact bytes32 fields. It checks the exact child link. The proposer signature has a shape check only. Consensus authentication relies on the separate sync committee checks.
- [Collection](first.mjs) uses the finalized Beacon slot to select the epoch boundary preceding the execution slot in this fork. It writes the initial observation with exclusive creation before invoking the [execution-first acquisition](../accounts/sources.mjs). No root or URL is learned from an archive. The initial slot must still be within the one-hour bound after verification. Collection order is checked, with at most 120 seconds to the source observation and 480 seconds to finish the recorded comparison. The stricter internal timing limits still apply.
- On restart, require an explicit slot and root and independent digests. Recheck the supplied bootstrap, the committee-finalized header and the proof bytes under the caller's pins. The older comparison slot 11,794,304 is separately read back from the Beacon API. It cannot replace the starting checkpoint. The signed descendant at slot 11,795,296 used 495 participants at signature slot 11,795,361. The historical walk covered 337 committee transitions with at least 365 participants.
- This is a contemporaneous HTTPS comparison. A saved observation does not prove a past TLS session, the order in which a different operator collected data, or that apparently separate origins have independent backends. There is no durable anti-rollback guarantee if the caller loses the external reference. Never treat `report.json` or a self-reported timestamp as a new trust anchor. No path here accepts a signing request, creates a privileged operator, changes contract rules or advances the release.

## Results and retained failures

The first live attempt selected slot 11,795,168 and stopped while acquiring history. It produced no complete proof and remains **INCOMPLETE**. The reason was not conclusively isolated. The retained run uses a fresh directory and new selection. [All 34 offline tests](first.test.mjs) passed with no skips. They cover altered genesis, false finality, malformed or substituted headers, reused endpoints or keys, collection order, timestamps, a different external pin, and changed receipt and account commitments.

The separate historical rerun matched both target blocks. Geth and EELS agreed on all 105 receipts and 285 logs at 12,332,195 and all 117 receipts and 343 logs at 12,333,044. Seven transactions reverted. Four storage values per block concerned the beacon roots contract. Ethrex supplied a separate payload result. No historical CAW account, live transfer or public wallet authorization was inferred.

Please record the exact commit and interpreter versions, source and archive provenance, collection failures, whether a source changed its key, and every difference in the ordered digests. Publish no credentials, private lookups or user records. A repeat by someone who chooses their own checkpoint and independently obtains their archives is still required.
