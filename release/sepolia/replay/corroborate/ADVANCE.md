# Restart from a separately verified signed Sepolia checkpoint

A new operator can close the reader, retain a short chain of **external fingerprints** separately, then authenticate the previous signed point again before advancing. This is read-only. The archive cannot change the endpoint policy or nominate a starting block. No private key, wallet, transaction submission, contract installation or funded public network is involved.

## Result from December 16, 2026

At 18:27:14 UTC both pinned checkpoint services reported slot **11,809,248** and root `0x394a9f645e41389e245a2bc4fe5255affe8d627a45149f0aec4d576fcb1e3738`. Another pinned service reported that header as canonical, finalized and non-optimistic. The signed update had **470 of 512** participants. The two implementations followed a separately chosen [earlier publication](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7733948123) and Geth's embedded checkpoint, respectively. The latter covered 339 committee changes. These roots and observations do not establish independence of service operators or authenticate the original root for a new user.

The newly derived execution parent 12,351,039 committed to the ancestor at 12,350,901, whose parent beacon root matched the [previous signed checkpoint](LINEAGE.md) at 11,809,088. In a new process both observations reopened identically, with historical status. A separate path through 12,342,848 and 12,334,657 recovered the **same ten historical headers** as before. The recovery selected those headers by height. [Live observation](reference-advance/live.json) · [Offline restart](reference-advance/reopen.json) · [Historical headers](reference-advance/headers.json)

An initial attempt failed before full external validation. A second was rate limited after gathering the earlier portion of the evidence. Both were discarded as incomplete. The successful capture started in a fresh directory. A 429 during the later reads can trigger at most two pauses, of 20 and 40 seconds. No endpoint substitution or relaxed time check is permitted.

## How trust crosses the restart

1. The operator supplies the policy, historical committee inputs and a separately retained SHA-256 for each generation. The example pins in this repository are suitable for reproducing this observation only. A policy, report and fingerprint from a single archive cannot authenticate each other.
2. The verifier recomputes committee membership, signatures, finality, execution ancestry and each previously witnessed record from raw data. No saved verdict, cached committee set or copied root is treated as evidence.
3. The second verifier previously checked signed beacon roots independently. Now [the Go reader](lineage.go) additionally builds the beacon header tree, checks all eleven siblings for the signed bid's parent execution hash, re-hashes execution headers and opens the history trie paths. It independently derives the walk to the exact adjacent slot with the prior beacon root. If the checkpoint services trail the signed tip, the extra link is checked too. The JavaScript reader compares the complete routes, neighbor commitments and signed parent. See the [Gloas light client specification](https://github.com/ethereum/consensus-specs/blob/master/specs/gloas/light-client/sync-protocol.md), [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935) and [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788).
4. The successor policy retains the original endpoints and pins. Its starting point is the previous **signed** slot and root. Its history target is two heights after that signed execution parent. This narrow path needs adjacent slots. If the chain skipped one, the proof is incomplete. All later observations must advance the previous signed slot. A report, a half-written directory or a stale lower floor cannot substitute for the separately retained chain.
5. Each advance writes a new directory and leaves the previous one intact. Save the new fingerprint separately after success. Keep the latest externally known chain length and pins. A caller who deliberately supplies only an older valid prefix cannot detect that omission from the prefix alone.

## Repeat offline

Use the [operator tools](README.md) and historical period files from the preceding trial. Start in `release/sepolia/replay/corroborate`. Keep the lock files and both reader binaries under your own control. The example files contain public protocol evidence only.

```sh
old=reference-lineage/checkpoint
p1=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
new=reference-advance/next
p2=f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd
h=a3efd415e3f5aca28c5623a651df2d6c613afc740674390d42c39b8fa74fa02a
node advance.mjs verify source.json "$HISTORY" "$old" "$p1" "$new" "$p2"
node lineage.mjs verify "$new/choice.json" "$HISTORY" "$new/checkpoint" "$p2" reference-advance/full.json "$h"
node advance-controls.mjs source.json "$HISTORY" "$old" "$p1" "$new" "$p2"
node binding-controls.mjs source.json "$HISTORY" "$old" "$p1"
node binding-controls.mjs "$new/choice.json" "$HISTORY" "$new/checkpoint" "$p2"
node binding-controls.mjs source.json "$HISTORY" example 6a8c5299037e7895f4a47d562a1e7d4d1dadafceb393d1f791bf4a9e5cb43f05
```

The first command authenticates the trust chain for the following historical header check. A standalone header check with a choice picked by the archive does not carry that assurance. Compare the pins with separately held records when conducting a real recovery.

| Checks reaching the inner Go reader directly | Refused inputs |
| --- | ---: |
| [Earlier signed slot](reference-advance/base-controls.json) | 70 |
| [Delayed checkpoint service case](reference-advance/lag-controls.json) | 80 |
| [New observation](reference-advance/binding.json) | 61 |

[Restart controls](reference-advance/order.json) exercise omitted and duplicate pins, inverted order, a changed endpoint pin, the wrong beacon or height, a report without evidence and replacement by a previous witness. These counts describe changed-input checks. They are not additional signatures or independent operators.

## Advance an operator's own observation

```sh
node advance.mjs --online "$CHOICE" "$HISTORY" "$FRESH" "$BASE" "$OLD_PIN"
# Save latestFingerprint separately. Close the reader before reopening.
node advance.mjs current "$CHOICE" "$HISTORY" "$BASE" "$OLD_PIN" "$FRESH" "$NEW_PIN"
```

Append additional directory and external pin pairs in chronological order. The bound is four advances. `current` rechecks recency against the local clock and rejects observations over one hour old. `verify` always reports historical scope. The retained checkpoints eventually fall outside the supported committee coverage. A new operator still needs an independently authenticated [weak subjectivity checkpoint](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). Recorded Web PKI observations are not portable proofs of an earlier TLS connection.
