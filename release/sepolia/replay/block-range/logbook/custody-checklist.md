# Private cutoff card for a funded name rehearsal

Each participant keeps a separate copy. Use role labels in the shared record. Keep identities, addresses, file paths, timestamps that identify people, proof files, pins and exchange values private. A checkbox records an observation. Software cannot establish who held a copy or when.

## Before the cutoff

- [ ] **Witnesses.** Reference observer ___ Outage witness ___ Shared duties or dependency ___ How each participant confirmed identity independently of the archive ___ One observer may cover both jobs for the first rehearsal if independent of A, B and the builder.
- [ ] **Files.** [Private inventory](custody-inventory.md) recorded after confirming both offers ___ Persistent holding folder ___ Card location outside holdings ___ Separate digest location ___ Counts and bytes ___ Separate source revision, runtime, commands and independent backup ___
- [ ] **Restart.** Actual recovery machine restarted ___ Inventory and agreement rechecked from the saved locations ___ Both independently ready ___ Earliest and latest plausible UTC times including clock error and observer uncertainty ___

- [ ] **People.** A ___ B ___ Independent observer ___ Who will choose the challenge after the outage? ___
- [ ] **Scope.** Commit ___ Mode ___ History ___ Planned cutoff in UTC ___ Time reference and known clock differences ___
- [ ] **Custody.** My role ___ I retained the records on ___ from ___ under the control of ___ Shared upstream, provider, backup or other dependency ___
- [ ] **Outside references.** If using a [separate reference observer](custody-reference.md), record who chose the round and how I independently authenticated the observer and checked the fingerprint before the cutoff. Record where and when I authenticated the end hash and ordered program binding apart from this archive. For the receipt trial keep the 11-view reference. For the storage trial keep both frames at 97 and 170. Agree on the same policy.
- [ ] **Exchange.** Each side retained the round identifier, the two offers in A then B order, and the matching seal apart from the archive. Record both acknowledgments and the observer's time ___
- [ ] **Reopen.** On my intended restore host, start a new offline shell, reopen only my retained copy, load the [round variables and function](CUSTODY.md#before-the-outage) from my own notes, then run `run_round ready "$A" "$B" "$SEAL"`. Record scope, counts, time and any failure. Confirm both parties independently did this ___

**Stop if any material is missing or differs.** Reconcile before the outage or record **NOT RUN**. The ready command recomputes both offers and checks the saved seal locally. It never checks the other disk, generates a challenge or restores a personal view.

## After the cutoff

- [ ] Observer records actual UTC, how builder services were unavailable, how access to their files was prevented, and whether either party still had network access ___
- [ ] Observer records who issued a fresh challenge **after** the outage and when ___ Compare with the actual cutoff time, including any time uncertainty. Require both reopens strictly before the outage, and the outage strictly before the challenge, even at the edges of the time windows. Otherwise mark the order unverified.
- [ ] Both run [answer, check and private restore](CUSTODY.md#after-the-outage) from their own holdings. Record aggregate outcomes, transfer and original writer checks, a negative control and the earliest discrepancy ___

Return only the revision, scope, general provenance, shared dependencies, isolation method, agreed non-identifying timing, counts and failures. Disclose if one person ran both roles. A rehearsal with files received later cannot show earlier custody.

This card follows [ahdmesh's R-01 recommendation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/100#issuecomment-7897436643). He independently reproduced all ten steps and compared 96 historical fields and 16 terminal fields on the public 12-block fixture at `82103221`. He simulated both roles with a single operator. Independent custody of the original local 170-block histories was **NOT RUN**.
