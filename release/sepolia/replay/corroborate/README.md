# Recent Sepolia checkpoint from a separately chosen ancestor

[Check every parent across both starts](origin/PARENTS.md) · Both operators can follow the later finalized root through all six retained points. A missing parent or conflicting observation stops the comparison. External capture remains open.

[Reopen both starts after a restart](origin/COLD-STARTS.md) · Each holder checks both starting packets before and after a reboot. One missing confirmation stops the comparison. External custody remains open.

[Two different starting records](origin/SEPARATE.md) · A stricter operator exercise with four local checks, a common reservation and two distinct finality updates. External run pending.

[Setup and exact test counts](REVIEW.md) · Install dependencies in `integration/local-console` before opening the checkpoint tests. A missing Go reader leaves the comparison incomplete.

[Find a starting root outside the archive](origin/README.md). Two pinned execution endpoints and a separate canonical beacon header led to the same signed head as a nine-observation replay through 343 committee transitions. The saved sample is historical. Outside trust remains open.

This read-only companion to [the archive operator](../operator/README.md) checks whether a new finalized execution parent descends from a root an operator chose independently. The normal archive reader still requires its own chain, checkpoint and target checks. There is no wallet, signing, contract, private messaging or testnet activation in this tool.

[Follow an eighth observation across a committee change](CONTINUE.md), verify all 228 receipts and restore two historical pilot views from four separately held files. Follow the [missing evidence example](CONTINUE.md#missing-evidence) to request only the omitted proof.

[Recover after a multi-day interruption and verify every receipt](GAP.md) follows seven observations, including an independent repair of a missing execution link.

[Rebuild committee history from separate stores](ROTATIONS.md) when a successful response contains holes. A historical reproduction combined 251 updates from one source with 87 missing periods from a second.

[Compare two archives at the same block heights](PROJECTED.md). The [offline receiver](HANDOVER.md) checks the same history, receipts and public account proofs from partial copies after a restart.

[Rebuild the candidate and check block 12,373,674 in offline browsers](RECEIVER.md) from the same authenticated history. The real clock rejects the old observation.

If an execution source fails, see [how to change it without replacing prior checkpoints](REPLACEMENT.md).

Read [how to reopen and advance a signed point](ADVANCE.md) for the newer two-generation example. It checks the parent execution commitments and ancestry again with Go, including the case where a service is behind the committee. These checks also apply to this earlier packet.

[Verify a later checkpoint and resolve a missed boundary](WINDOW.md) from two sources of state proofs. This third observation needs the newer execution state only for the history proofs. Both JavaScript and Go check the two timestamped beacon roots and block history independently.

## Recorded public evidence

[WD-27 reported an earlier checkpoint](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7733948123) on December 15, before this collection. The recorded slot is 11,800,064. Verify the **full root** and its provenance separately before considering this example. WD-27 disclosed that this came from public services. The example policy and evidence sitting side by side in this repository do not make the prior root trusted.

On December 16 the two pinned checkpoint services agreed at 11,808,288. A third pinned service reported a canonical, finalized and non-optimistic header. Its proven execution parent is 12,350,179. A proof through the block-hash contract reaches 12,342,548, whose adjacent parent beacon root is the prior root. The next signed observation at 11,808,320 reached the earlier result through 12,350,209 → 12,350,181. [Measured result](result.json) and [changed-input checks](rejections.json) apply to this bounded collection.

The historical rotation record for period 1440 finalized slot 11,796,480, earlier than the selected root. We prove that both bootstraps contain exactly the same current sync committee before using the earlier update to authenticate the next keys. The signed bid and state paths, participation and signatures still have to verify. That earlier header cannot become the accepted tip. The final signature had 470 participants. A second reader using Geth's embedded root at 9,032,384 verified 339 committee changes to the same signed header. Both readers use public consensus data. Distinct implementations do not establish independent operators.

## Reproduce offline

Use the Node 24, Go 1.27.5, locked Go module cache and local-console dependencies in the [operator environment](../operator/README.md). Start at the repository root. Use a private, ordinary local directory for untrusted evidence. Never execute programs in the input folders.

```sh
r=release/sepolia/replay
a=$r/corroborate
root=0x48a89c9ea7ba19de2931797974cf8722344ab231c0edada278b108ef74125478
# Choose a fresh directory and set HISTORY to your separately obtained period files.
node "$r/archive-recovery/periods.mjs" --files "$root" "$out/periods" "$HISTORY"
# For a historical reproduction only, compare the published source and packet.
pin=6a8c5299037e7895f4a47d562a1e7d4d1dadafceb393d1f791bf4a9e5cb43f05
node "$a/witness.mjs" verify "$a/source.json" "$out/periods" "$a/example" "$pin"
node "$a/controls.mjs" "$a/source.json" "$out/periods" "$a/example" "$pin"
```

If the 35 historical files are missing, the operator's explicit `--online` mode for periods can collect them from the public consensus service. Historical periods are hashed by the existing recovery utility and signatures are checked again here. The result of `verify` is always historical, even on the day of collection. The changed-input checks first accept the unmodified packet. They then recompute the affected outer digests to exercise inner verification. The separate-fingerprint case checks the digest boundary itself.

## New observation

Use an independent, recent root and slot, the execution child at exactly the next slot, and three reviewed HTTPS public-key pins. Set `CHOICE` to a separately stored policy in the shape of `source.json`. Never adopt an archive's suggested policy. The history lock covers 1102–1439. The online command collects the remaining updates to reach a caller-selected prior in periods 1440–1448. This version accepts at most four further rotations and the existing history proof bounds.

```sh
node "$a/witness.mjs" --online "$CHOICE" "$out/periods" "$out/new"
# Keep the resulting fingerprint elsewhere. Check again on the other machine.
node "$a/witness.mjs" current "$CHOICE" "$out/periods" "$out/new" "$PIN"
```

Both times are measured from beacon slot time. Collection requires a checkpoint within one hour and a five-minute observation interval. Reopening with `current` enforces the one-hour limit at the end of verification. Unavailable transitions, skipped required slots, nonadjacent parents, missing evidence, changed TLS keys, stale observations or disagreement stop the check. Discard partial results. Never use a historical success to skip the current check.

The fingerprint binds bytes after collection. It cannot prove the earlier TLS conversation offline. A new operator must independently establish the starting root and assess the sources, clock and weak-subjectivity assumptions. The example does not prove an unaided trust bootstrap, recover a public funded CAW account, replay a full Sepolia execution block or grant public acceptance.

[Continue to checkpoint-linked receipt recovery](LINEAGE.md) for the separate complete two-block execution experiment.
