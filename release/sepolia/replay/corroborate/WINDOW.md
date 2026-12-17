# Recover two checkpoints from a recent Sepolia state

A service that retains only recent proofs can help verify an older checkpoint. The reader requests proof data from the **newer** execution state. The four account proofs open six storage words in total. Two independent implementations check the values and the state paths.

On December 16, 2026 at 18:51:47 UTC, two checkpoint services and a third consensus source agreed on the Sepolia block for slot **11,809,376**. Its beacon root was `0x30395358e65adee0602402cce05fe23a2341112a0a3c7eed4bf356d59ba82fe0`. The update at slot 11,809,442 had 470 participants. The [restart procedure](ADVANCE.md) verified three retained observations including this one. JavaScript followed the operator's earlier root. Geth began at its embedded checkpoint and checked the committee transitions. The signed bid committed to execution parent **12,351,158**.

## Read the older commitment

At 18:52:15 UTC [the window reader](window.mjs) obtained data from PublicNode and ethPandaOps. Each answered at height 12,351,158. For each service both readers checked the contract code hash, account and storage commitments and the following values.

| Proof | Position | Required value |
| --- | --- | --- |
| [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935) | Execution block 12,351,041 modulo 8,191 | Hash of the header immediately after the older beacon slot |
| [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) | Timestamp 1,797,444,588 modulo 8,191 | That exact timestamp |
| EIP-4788 | Same index plus 8,191 | Beacon root for slot 11,809,248 |

The earlier header must independently name that same beacon parent. The timestamp rules exclude reused positions. The proof step issues no account queries at 12,351,041. Earlier consensus inputs, header bytes and the separately held pins are still required. [Captured result](reference-window/live.json) · [51 rejected changes to the second reader](reference-window/refusal.json)

## Resolve a missed epoch boundary

An earlier acquisition stopped because the finalized header was at 11,809,343, one slot short of an epoch boundary. The exact-slot reader still refuses that input. The [boundary reader](boundary.mjs) answers a different question once a later checkpoint has finalized. Which block was most recent **at or before** the requested epoch start?

For epoch 369,042 the requested slot is **11,809,344**. Both providers supplied another pair of beacon contract words at the later execution state, for the timestamp of slot 11,809,346. Both paths committed to the beacon header for slot 11,809,345. Each implementation independently recomputed two SSZ header roots. The committed 11,809,345 header names 11,809,343 as its direct parent. This establishes that the earlier block covers the missing boundary. A missing HTTP response alone could never prove this. See the [beacon chain specification](https://ethereum.github.io/consensus-specs/specs/phase0/beacon-chain/#get_block_root), [result](reference-window/boundary-result.json) and [40 changes rejected independently by both readers](reference-window/boundary-tests.json).

The caller chooses a boundary and a locator slot whose execution stores the first later header. These hints cannot override the state proofs. The two headers must bracket the epoch directly. The locator must be later than the child and earlier than the trusted checkpoint. This profile allows up to eight slots on either side and eight from child to locator. A result is a finalized ancestor only. The tool never treats it as a direct committee vote for the requested epoch, invents a block in the gap or updates the root policy.

## Reproduce from the public files

Use the [pinned environment and period files](README.md). Start in `release/sepolia/replay/corroborate` with an absolute path in `HISTORY`. These Bash commands use the published pins for historical reproduction only. An operator authenticating a new checkpoint must retain independent pins outside the archive.

```bash
p1=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
p2=f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd
p3=2d21b236f3e171b4eddf4507dc90c17d5752535babf6c885e7714124816adcee
wp=1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b
bp=201f25fdc1b77a88b037d47ac0c7aa91e91009f9fc79143006557d8ee0ecf903
file=reference-window/boundary.json
chain=(source.json "$HISTORY" reference-lineage/checkpoint "$p1" reference-advance/next "$p2" reference-window/current "$p3")
node window.mjs verify "$wp" "${chain[@]}"
node window-cases.mjs "$wp" "${chain[@]}"
node boundary.mjs verify "$file" 11809344 11809346 "$bp" "$wp" "${chain[@]}"
node boundary-cases.mjs "$file" "$bp" 11809344 11809346 "$wp" "${chain[@]}"
```

## Reopen consecutive windows

[The four-checkpoint restart](RESTART.md) verifies the retained pair above together with a subsequent pair at 12,352,904. It checks the earlier storage file on the way to the newest point.

## Read a new point

```bash
node window.mjs --online "$POLICY" "$HISTORY" "$FRESH" "$BASE" "$BASE_PIN"
# Retain checkpoint and proofSha256 separately as NEXT_PIN and PROOF_PIN.
node window.mjs current "$PROOF_PIN" "$POLICY" "$HISTORY" "$BASE" "$BASE_PIN" "$FRESH" "$NEXT_PIN"
node boundary.mjs --online "$NEW_FILE" "$BOUNDARY" "$LOCATOR" "$PROOF_PIN" "$POLICY" "$HISTORY" "$BASE" "$BASE_PIN" "$FRESH" "$NEXT_PIN"
```

The window command requires a fresh, unoccupied directory and a direct link within one history window. Continue [the chain](ADVANCE.md) by appending directory and checkpoint fingerprint pairs. After collection keep the proof file and the separate fingerprint of every input. A partial capture cannot be resumed as a successful window. An aging provider may decline to return the requested state. The historical command remains usable from complete saved files when the one-hour recency check expires.

All three pre-existing trust limits remain. Transport evidence cannot retroactively establish TLS identity offline. Two services can share infrastructure. Neither this packet nor the supplied policy can create a new user's initial trust. This is a public consensus and history experiment. It carries no funded CAW assertion, wallet authorization or deployment.
