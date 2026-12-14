# Reading the same account with two implementations

[Historical result](verified.json) · [Disposable account](local-example.json) · [Combined check](combined.json) · [Parent receipt reader](../receipts/README.md)

**PASS_WITHIN_SCOPE** for two historical Sepolia blocks, a separate public balance proof and ten local account transitions. **BLOCKED** for recovery of a public funded CAW account. **INCOMPLETE** for independent ownership of the infrastructure. No signing, retransmission, deployment or user lookup is needed for the historical checks.

A different reader should be able to answer three questions.

1. Where did the checkpoint come from? [sources.mjs](sources.mjs) obtains the proposed root and an older comparison root directly. #80 took those two values from an operator's file.
2. Did the archived blocks produce the claimed outcomes? [historical.mjs](historical.mjs) calls #80 unchanged. Geth and EELS compare every consensus receipt. Ethrex adds a payload verdict.
3. Do both implementations see the same state before and after execution? [reads.py](reads.py) obtains the values again from a witness, without Geth's responses. [reads.mjs](reads.mjs) compares the ordered replies only after both sides have completed.

### What ran on Sepolia

| Block | Receipt pairs | Reverts | Logs | Account reads | Storage values |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 12,332,195 | 105 | 4 | 285 | 2 | 4 |
| 12,333,044 | 117 | 3 | 343 | 2 | 4 |

The account here is the [beacon roots contract](https://eips.ethereum.org/EIPS/eip-4788). These blocks are nonconsecutive. The results say nothing about continuous partial-state execution or availability between them. We downloaded both public batches again and matched the raw SSZ bytes against the earlier controls. Repeating a download from one publication is still one source.

[The separate wallet sample](sample-proof.json) is for the public address ending in `dead` at block 12,337,597. [sample.mjs](sample.mjs) repeats the checkpoint verification and checks the account path under that exact execution state root. Its 2,725,321,132,283,840,722,031 wei is historical Sepolia ETH. No CAW balance, identity, control or current value follows from it. The offline result does not authorize a browser transaction.

### What ran locally

A fresh disposable Anvil exercise supplies ten events. [local.mjs](local.mjs) rebuilds partial Patricia tries, discards stored getter answers, and compares two readers over the same states. The replay includes registration, deposit, stake, follow, like, reCAW, unstake, withdrawal, a publish at transaction index 1 and transfer. There are 352 comparisons (166 before, 186 after), including 120 account proofs covering 331 storage keys, 95 code reads and 137 getter results. Pre/post refer to block boundaries.

For the transfer, @nightjar moved from epoch 1 to 2. Both owners' corresponding views had 38,950 tCAW available including pending amounts and 50 staked. The 5,000 lifetime staking counter records prior earnings. Adding it again would overstate the 39,000 total. The transfer changed the total by zero. The [example](local-example.json) uses disposable addresses and transaction hashes. A fresh run may produce different identifiers.

This path does **not** authenticate a full Anvil state root, execute a second full local chain or reconstruct live funds from Sepolia. The fixture supplies the state and code. EELS executes the permitted getters from scratch. Both readers depend on the same deployment layout, question selection and application rules. A shared error in those rules could survive this comparison.

## Repeat the measurement

Use a private Linux checkout with exact file bytes. Run from the repository root. Review the inputs and dependency locks before executing anything. No real account, key, public relay or funds are required.

1. Follow [the onboarding setup](../onboard/README.md#repeat-the-public-controls) for Node 24.20.0, locked JavaScript modules, Go 1.27.5, the Geth reader, chain helper and `CAW_ONBOARD_INPUTS` with `history/` and `stateless/`. The review ZIP used here had SHA-256 `c599b4dfb8b3fa569a221d26d794bf32f90fa5c8499ad716cf5c30bcc9d7f24f`. There is a [separate acquisition route](../independent/README.md#reproduce-from-a-separate-publication). Verify both SSZ digests below. Supply committee files through the signing period. Review changes to historical updates individually.
2. Build [Ethrex](../diverse/README.md#build-the-native-host) and [EELS 21.0.7](../diverse/eels/README.md) with CPython 3.12. Set absolute `CAW_ETHREX`, `CAW_EELS_PYTHON` and `CAW_EELS_SOURCE` paths and your independently measured `CAW_ETHREX_SHA256`. The measured digest must match the executable. Compilers can change this one field. The comparator retains every protocol measurement.
3. For the combined run generate new local fixtures with Anvil 1.5.1 and the [reviewed adapter setup](../../browser/adapter/README.md#what-you-can-run). Use an empty private parent and fresh destinations. `verifier` below is a checkout of skalenetwork/mldsa-solidity at `088fee22dcacfc788fbf79bcc1b62daf4f26a5cf`. No output in this private directory should be published.

~~~sh
set -eu
umask 077
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
p=release/sepolia/replay/accounts
sha256sum -c "$p/SHA256SUMS"
work=$(mktemp -d)
node release/sepolia/browser/adapter/artifacts.mjs "$verifier" "$work/four.json"
export CAW_RECOVERY_DATA="$work/data"
node release/sepolia/browser/continuity/exercise.mjs "$work/four.json" "$CAW_RECOVERY_DATA"
export CAW_PERIODS="$CAW_ONBOARD_INPUTS/history"
ssz="$CAW_ONBOARD_INPUTS/stateless"
node "$p/reproduce.mjs" "$ssz"
node --test --test-concurrency=1 "$p"/*.test.mjs
~~~

Expect [this summary](combined.json) and zero skipped tests. `reproduce.mjs` runs each measurement again, then compares against the historical output. No result JSON supplies a trust decision. For separately obtained SSZ files, replace the `ssz` argument with the absolute path to their directory. The two finality JSON files still come from `CAW_ONBOARD_INPUTS/stateless`. Check the digests of the **binary** SSZ files, including the schema bytes.

| File | SHA-256 |
| --- | --- |
| `12332195.ssz` | `12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73` |
| `12333044.ssz` | `9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d` |

### Run each check separately

The first three commands below have no local-account prerequisite. The last one requires the disposable exercise. Save the outputs separately in a private directory if you want to compare them later.

~~~sh
cfg=2b7da3daeb7d88a62e0892862a12a49dbd959b66c6968a17322bda0e4d312e11
src=bc078bbf116f7ceb5d50fa300f5df0015f4d28130546c55455e5895e034f5ac1
pin=97571f9a5d23fd918ee75c5096b39eb7ef908910c0acdc26eb7402ccf6c5af74
node "$p/sources.mjs" verify "$p/operators.example.json" "$cfg" "$p/record" "$CAW_PERIODS" "$src" "$pin"
node "$p/sample.mjs" "$CAW_PERIODS"
node "$p/historical.mjs" "$p/operators.example.json" "$cfg" "$p/record" "$CAW_PERIODS" \
  "$src" "$pin" "$ssz" "$CAW_ONBOARD_INPUTS/stateless"
node "$p/local.mjs"
~~~

The receipt and account digests bind different data. The receipt digest covers ordered transaction hashes and consensus receipt encodings. The account digest covers compact JSON of ordered [query, expected value] pairs without a trailing newline, after [proof verification](https://eips.ethereum.org/EIPS/eip-1186). The second process receives only queries and raw witness data. EELS independently computes the two account views and the post-state root. It does not export a second byte-for-byte RPC proof path or authenticate RPC metadata.

## Obtain a new observation

This optional command contacts public services and discloses your network address and requested blocks. The profile fixes two public routes in code. It cannot contact an arbitrary URL for either. Choose and authenticate the operator configuration and the five expected TLS public keys **before** contacting the sources. Keep a separate copy of the configuration digest. Expired certificates and changed keys require a new review. Do not automatically trust a replacement key. Use an independent synchronized node and the [manual enrollment path](../receipts/README.md#enroll-from-separate-sources) if this source policy does not fit your trust model.

~~~sh
node "$p/sources.mjs" --online "$operatorConfig" "$configDigest" "$newDirectory" "$CAW_PERIODS"
~~~

Use an unused destination. Verify the returned slot and root through an independent channel. Retain the returned source and observation digests outside that directory. To replay, substitute your own paths and digests in `sources.mjs verify`. Offline replay checks freshness at collection. It cannot renew a stale checkpoint or protect against rollback of your independent pins.

- The recent source supplied a finalized Sepolia header, the preceding epoch boundary and its exact next slot. The child commits to its parent's beacon root. A bounded search tolerates other skipped slots without substituting a neighbor for either required slot.
- The Willow root must be older. Three other execution services must agree on the very same finalized execution hash as the recent source. All five use different WebPKI-validated, pinned TLS keys in this run. The execution and beacon proof sources and archive occupy three more distinct origins.
- The [record](record/source.json) begins at slot 11,794,848, with a comparison at 11,794,304. [#80's checks](../receipts/checkpoint.mjs) validate the storage proofs, the signed descendant at 11,794,912 (495 participants, signature slot 11,794,977), the reverse link through the exact child and the historical committee walk (337 transitions, minimum 365 participants). No automatic fallback selects another trust anchor.
- The recorder retains the bounded historical bootstrap at 11,771,904 and the two fixed replay targets. Its windows, valid fork, proof availability and same-period restrictions still apply. This is a historical experiment, not a forever-valid checkpoint service.
- Distinct keys and addresses do not prove separate operators, infrastructure or absence of collusion. Local HTTPS observations are not third-party attestations. A fresh reader still needs a [trusted recent checkpoint](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). Never use a bundled digest to authenticate a new installation.

## Failed attempts retained

The first candidate boundary, 11,794,816, had no exact child at 11,794,817. The next available slot was 11,794,818. We rejected the boundary. A subsequent bridge attempt did not finish. A new collection completed and the retained bytes passed a second offline replay. A changed TLS key stopped acquisition.

The first EELS reconstruction disagreed on the state root. On a cold witness view, the implementation had no cached storage roots for balance-only and nonce-only changes. Reading each changed account from the authenticated parent before applying the diff restored those roots. The equality check stayed in place. The higher-level tests also change an epoch, a slot, a code result, a getter, a count, a digest and a complete receipt claim. None can advance the release stage.

No result here closes the independent trust, economic or public deployment decisions in [the release package](../../review/). A second reviewer should choose their own trust source and acquire the two witnesses independently, then compare the ordered hashes and report any inputs they could obtain only from us. Never include private lookups, local credentials or private account data.
