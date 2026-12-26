# Can the third observer reopen the root they actually trusted?

**External test open.** A third observer C brings the literal bootstrap and its first signed proof from before A or B chose their starts. Neither website, the later archive nor the two recovery stations should choose C's reference. [Ethereum weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) still requires the operator to obtain an authentic starting value. Matching providers, timestamps in a file, a handle, a digest or a successful command cannot establish that fact.

[Read the inputs](standing-source.mjs) · [Check both readers](standing-verify.mjs) · [Capture a local update](standing-fetch.mjs) · [Keep a private receipt](standing-note.mjs) · [Volunteer](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

## The additional check

The [outside record](OUTSIDE.md) already compares six or more observations with both beacon parent walks. In that mode the origin digest is a private assertion. With `--standing`, the same digest must open the earlier reference and actual proof, under the recorded Sepolia genesis. The two held starts, station restarts, return proofs, parent histories and execution histories are all still required. No successful report is an input.

1. Recompute C's original beacon header from all five SSZ fields. Compare its slot, block root and state root with the values read back on an independently recognized channel. Recheck C's first finalized block at start plus 64 and its execution hash and height.
2. Under the **same** C bootstrap, check a signed update for the last pre-cutoff holder observation, then a later one for the exact reserved target. The last signature slot must follow both other signed returns. The archive's own update must be later still. The signed block, execution height, hash and state root must agree.
3. At that last execution state both A and B independently obtain the three occupied [beacon root entries](https://eips.ethereum.org/EIPS/eip-4788) with exact timestamps for C's start, C's first finalized block and the new start. Both must also show the [earlier execution hash](https://eips.ethereum.org/EIPS/eip-2935) at C's first height. JavaScript reopens both sets of proofs. The Go reader rechecks the history, committee signatures and signed execution binding. One missing reading stops the run.
4. Each of C's paths begins at the retained bootstrap, with zero or one period change. The transition count follows the signature slot. A carried update and any needed bridge must survive unchanged. The initial receipt must predate the oldest holder start. It expires within an hour of its start and 30 minutes of the first finalized slot for initial capture. At final comparison the earlier of the existing expiry and 24 hours from C's start applies, less clock error. A terminal block has at most 30 minutes. These are conservative trial limits, not an Ethereum rule. Historical mode still enforces original order and recorded ages.

This is read-only. The observer can make their comparison fail by refusing a response. They cannot change a balance, approve a chain, choose the other parties' sources or sign an action. A person choosing a different observer starts a new round. Keep failed rounds. Do not manufacture a different root by changing the peer or bootstrap after seeing the archive.

## Before any cutoff

Use [the existing setup](../REVIEW.md) in a disposable reviewed checkout. Run the following commands in this directory. Use Linux, 0700 private directories, absolute paths, fresh output names, an independently assessed UTC error bound `E` of 1 to 60 seconds and no network during comparisons. Record errors and stop if the bound is unknown. Use the SHA-256 read back separately for each file, never a label from the file transport. Keep every version. Names, contacts and private paths never belong in public reports.

C should already operate a synchronized client or have an independently recognized checkpoint history. Check who operates the client, where it got its bootstrap, every upstream and whether anyone shares a dependency or administrator with A, B, the archive, or the builder. List those control domains consistently in the reservation and [outside log](OUTSIDE.md). If origin, operator or clock evidence is unavailable, report **INCOMPLETE** even if the software agrees. C needs the [reopened reference and proof](ADVANCE.md) from that separate origin. Copy neither A's nor B's start. Take the three readback values from the authenticated source, separately from those files.

~~~bash
cref=("$C_REFERENCE" "$PIN_C_REFERENCE")
unshare -rn node standing-note.mjs begin "${cref[@]}" "$C_PROOF" "$PIN_C_PROOF" \
  "$E" "$C_SLOT" "$C_ROOT" "$C_STATE" "$RETAINED"
held=("$RETAINED" "$PIN_RETAINED")
~~~

Use the returned `sha256` as the outside log's `ORIGIN`. After more than twice the clock uncertainty, begin the log. Follow [the outside instructions](OUTSIDE.md) for the four earlier rows, both current rows and any extras. C's first finalized slot must be **older** than every row. The log must begin before the first row's slot. Record the last earlier row while C still sees that finalized block. After the clock gap, read C's own loopback execution and beacon clients. No history provider receives a username.

~~~bash
prefix=("$PRIOR_LOG" "$PRIOR_SHA")
node standing-fetch.mjs "${cref[@]}" "${prefix[@]}" "$EL_C" "$CL_C" "$EARLY_FRAME"
unshare -rn node standing-note.mjs before "${held[@]}" "${prefix[@]}" \
  "$EARLY_FRAME" "$PIN_EARLY" "$BEFORE"
mid=("$BEFORE" "$PIN_BEFORE")
~~~

Retain the raw outputs and separately compare pins **before** the cutoff. Run the existing [two-station exercise](COLD-STARTS.md). Preserve the full outside log before the reservation. This timing exercise for Sepolia does not change the outage rules for the separate funded social trial.

## After reservation and before the archive

After the required clock gap from the reservation, each station independently records history for C's reference on its own execution and beacon nodes.

~~~bash
# A
node advance-source.mjs --local "${cref[@]}" holder-a "$A_HISTORY" "$EL_A" "$CL_A"
# B
node advance-source.mjs --local "${cref[@]}" holder-b "$B_HISTORY" "$EL_B" "$CL_B"
~~~

Obtain the two original signed returns. While the same finalized block is still visible, wait for a strictly later signed update on C's local node. Allow more than twice the clock bound after both history recordings. Retain the following receipt before either parent walk starts. The frame binds the received beacon block and state, with its actual execution data. The offline notes are unverified input records only.

~~~bash
full=("$FULL_LOG" "$FULL_SHA")
node standing-fetch.mjs "${cref[@]}" "${full[@]}" "$EL_C" "$CL_C" "$LATE_FRAME"
unshare -rn node standing-note.mjs after "${held[@]}" "${mid[@]}" "${full[@]}" \
  "$LATE_FRAME" "$PIN_LATE" "$A_HISTORY" "$PIN_A_HISTORY" "$B_HISTORY" "$PIN_B_HISTORY" "$AFTER"
standing=("${held[@]}" "${mid[@]}" "$AFTER" "$PIN_AFTER")
outside=("${prefix[@]}" "${full[@]}")
~~~

Finish the [two parent and execution walks](PAYLOADS.md). Use their arrays, the two cold station confirmations, and the independently fixed tip. The first command uses **27** distinct file and pin pairs. Reopen the archive only after checking that result and arranging for a distinct later archive observation. The second command repeats the checks before reading the archive. Use the [continuity arguments](HELD-CONTINUITY.md) and a different original archive start.

~~~bash
pre=("${complete[@]}" "${lines[@]}" "${walks[@]}" "${outside[@]}" "${standing[@]}")
unshare -rn node parent-held.mjs --standing current "$E" "${pre[@]}" "${tip[@]}"
unshare -rn node peer-continuity.mjs current standing-starts "$E" "${pre[@]}" \
  earlier "${earlier[@]}" later "${later[@]}" until "${tip[@]}"
~~~

If the target changes mid-collection, a slot was unoccupied, a receipt is lost, time runs out or any reader differs, preserve the failure and do not relabel an older result as current. A later archive cannot supply a missing origin or reset expiry. Report revision, tool versions, dependency overlap, role, observation ages, clock margin, missed checks, dissent and whether either machine needed assistance. No private control register, paths, pins, local files, usernames or credentials.

## Reproduce the control separately

Check prerequisites in [REVIEW.md](../REVIEW.md). Use the Node-only commands when Go is unavailable and record that limitation. Never count unavailable readers as successful tests.

~~~bash
unshare -rn node --test --test-concurrency=1 standing-policy.test.mjs standing-route.test.mjs standing-note.test.mjs
unshare -rn node --test standing-node.test.mjs
unshare -rn node --test standing-dual.test.mjs
~~~

The [fixture](standing-fixture.mjs) combines the public 21 December [short path](holder-check/short-path.json) and [advance](renewal-check/advance.json). It creates illustrative labels, a reconstructed prior packet digest, earlier and later receipt times, station comparison fields and intervening example headers. It cannot stand in for another person's retained files or a fresh run. Only the proof fixtures and three finality observations use the historical packets. The full parent walks are separately tested. No complete 27-pair external run has been supplied.

| Historical finalized slot | Signature slot in packet | Execution height |
| ---: | ---: | ---: |
| 11840384 | 11840450 | 12380003 |
| 11843488 | 11843553 | 12382887 |
| 11843776 | 11843849 | 12383153 |

All three are within the same period. A fresh rotation and a separately authenticated starting root remain open.

### Evidence from 26 December 2026 UTC

The in-memory JavaScript adapter passed seven policy groups, four route groups and one note group for this change. The same run passed the 13 existing outside and separate policy groups, including both groups of command checks with modeled files and time. The checks derived the three SSZ header roots and execution headers, reopened the historical state proofs on each side, and rejected missing, altered or out-of-order evidence. The capture tests used a modeled local response. The file tests also exercised duplicate paths, swapped stations and denied overwrites.

**26 December update.** The initial Windows run stopped for lack of free disk space. In an isolated Linux rerun at [7d79c137](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/7d79c13754dd10a1a5fbe349d386d8843fa292f8) the complete suite including the Node and Go checks passed 206/206. [WD-27's run](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8094480274) was 182/206 with Go unavailable. The [later historical comparison](ROTATION-FIVE.md) exercised real signatures and storage proofs. The full 27-pair external journey with live independent clients and separate custody remains open.
