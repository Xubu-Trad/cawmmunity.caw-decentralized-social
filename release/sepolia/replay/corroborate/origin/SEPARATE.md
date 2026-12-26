# When the two holders saved different starting points

**Open operator exercise.** Can two people who kept different Sepolia checkpoints before an outage independently rule out the wrong chain? This path lets either person veto a replacement history. It makes no automatic trust decision. It cannot establish the identity of a machine, custody, an outage, a clock or public release eligibility.

[Prior custody](ADVANCE.md) · [Policy checks](separate-policy.mjs) · [Offline replay](separate-starts.mjs) · [Eight tests](separate-policy.test.mjs) · [Older peer veto](HELD-CONTINUITY.md)

[Two independently restarted stations](COLD-STARTS.md) can also preserve their pre-cutoff records and withhold the older archive comparison until both confirm the same new target.

## What changes

The existing renewal compares two fresh observations against **one** prior checkpoint. Here each person brings a different earlier reference, its full signed packet, its separate fingerprint and the time they actually received it. Both people must check both starting points. Neither the archive nor the builder supplies a missing origin. A holder with only a social archive does not have to run this test or share that archive. Only public consensus and execution data enter this command.

1. Check that both earlier references and packets reopen under the JavaScript and Go readers. The earlier observations must occupy distinct, non-overlapping intervals, ordered by execution height. Check receipt dates, operator identity, originally trusted sources and any shared control separately.
2. From **each** synchronized local execution and consensus client pair, collect the occupied history entries for **each** start. Both histories must reach the same newer consensus and execution roots. Four responses from one operator do not meet the custody requirement.
3. Recheck the four proof sets and fix one private reservation **before** asking either beacon node for its next light-client update. Both holders retain and compare the same reservation digest outside the archive.
4. Obtain two different, later signature slots for exactly the reserved finality target. Each return must verify from both its own earlier bootstrap and the new start. Each path applies its own committee transition. A path already in the new period cannot reuse the other path's outgoing update.
5. Reopen everything offline. The [older comparison](HELD-CONTINUITY.md) can then require a **third** later signature and the same execution block. A storage proof collected later cannot conceal a checkpoint observation that actually happened first.

## Agree on custody before starting

Use the [prerequisite checks](../REVIEW.md) on both machines in advance. Use separate clocks with documented maximum error E in whole seconds from 1 to 60. Every variable representing a file is a canonical absolute path. Keep all inputs outside a public checkout in private directories. Obtain the file hashes on pre-established independent channels. Do not post private material or run programs from a backup. Never replace a missing hash with one calculated from a candidate supplied by that same source.

Use two genuinely held [restart packets](ADVANCE.md), including the transitions array even when empty. A and B can begin at different times and in either order. At each station the earlier reference must have been received within 3,600 seconds of its starting slot, allowing for uncertainty. Retain the raw proof and its original receipt, including any previous reference. The older of the two starts must still be inside the 24-hour trial window at the end of verification.

Use the [entry policy format](LOCAL-ENTRY.md#operator-input), with purpose `local` and both methods `held-checkpoint`. In this procedure, `a.record` and `b.record` are the SHA-256 digests of each holder's exact `reference.json` from restart. The two `received` values must refer to those exact earlier statements. The checkpoint field in each statement must identify the matching `proof.json`. Preserve the original canonical bytes. Check all declared controls against each other and against the excluded builder, archive and shared dependencies. A fabricated list of distinct tags could pass. Reviewers have to substantiate the claims separately.

Freeze this policy and authenticate its fingerprint **before** the declared cutoff. CUT means the witnessed cutoff UTC time in Unix seconds. Record who independently observed it and what stopped. No one is being asked to disable a public service. Wait for a new start strictly after CUT and the clock margin. The finality target is 64 slots ahead of that new start. Timeouts, skipped required slots, lost observations and stale or dissenting starts stop the run. Preserve prior attempts. Never delete the disagreeing branch to get a pass.

## Commands in the origin directory

These are templates for a new operator run on Linux with Node 24, Go and unprivileged namespaces. The EL and CL arguments below are local, nonprivileged loopback port numbers only. No API keys, wallets, cloud login or DNS changes. Set E, CUT, paths and all outside digests independently. Do not paste literal private values into shell history.

~~~bash
set -euo pipefail
umask 077
# A exercises both held starts using A's own clients.
node advance-source.mjs --local "$PEER_A" "$PIN_PEER_A" holder-a "$AA" "$EL_A" "$CL_A"
node advance-source.mjs --local "$PEER_B" "$PIN_PEER_B" holder-a "$BA" "$EL_A" "$CL_A"

# B exercises the same two starts using B's own clients.
node advance-source.mjs --local "$PEER_A" "$PIN_PEER_A" holder-b "$AB" "$EL_B" "$CL_B"
node advance-source.mjs --local "$PEER_B" "$PIN_PEER_B" holder-b "$BB" "$EL_B" "$CL_B"
~~~

The first letter identifies the earlier history. The second identifies the station. Coordinate the four calls inside 120 seconds. Each earlier history needs two distinguishable local observation times. Exchange the records and confirm the hashes and clocks. Disconnect from all sources for preparation.

~~~bash
a=("$PEER_A" "$PIN_PEER_A" "$PRIOR_A" "$PIN_PRIOR_A" "$AA" "$PIN_AA" "$AB" "$PIN_AB")
b=("$PEER_B" "$PIN_PEER_B" "$PRIOR_B" "$PIN_PRIOR_B" "$BA" "$PIN_BA" "$BB" "$PIN_BB")
base=("$POLICY" "$PIN_POLICY" "${a[@]}" "${b[@]}")
unshare -rn node separate-starts.mjs prepare "$E" "${base[@]}" "$CUT" "$HOLD"
~~~

Use **one** reservation, including its precise time. Both must authenticate the same bytes and keep HOLD_PIN separately. Each return reopens both starts, both observations per start and the reservation before contacting a single loopback beacon API. Allow more than twice the clock error after saving the reservation. Wait for different, newly signed slots while keeping the exact reserved finalized block. If the target advances, keep the failed round and start again from the four observations with fresh output paths.

~~~bash
fixed=("${base[@]}" "$HOLD" "$HOLD_PIN")
# A, on A's own client
node separate-starts.mjs return-a "$E" "${fixed[@]}" "$CL_A" "$RETURN_A"
# B, on B's own client
node separate-starts.mjs return-b "$E" "${fixed[@]}" "$CL_B" "$RETURN_B"
~~~

Exchange the raw returns and confirm their digests independently. Disconnect again. Run the full comparison at both stations with the same file order. The older veto accepts the same layout as [the existing peer procedure](HELD-CONTINUITY.md#separate-operator-procedure). Use that document to set the earlier and later arrays and obtain the expected slot and root independently of all files.

~~~bash
outside=("${fixed[@]}" "$RETURN_A" "$PIN_RETURN_A" "$RETURN_B" "$PIN_RETURN_B")
unshare -rn node separate-starts.mjs current "$E" "${outside[@]}"
unshare -rn node peer-continuity.mjs current two-starts "$E" \
  "${outside[@]}" earlier "${earlier[@]}" later "${later[@]}" until "$FINAL_SLOT" "$FINAL_ROOT"
~~~

Replace `current` with `historical` only to investigate previously captured bytes. Historical replay grants no fresh lifetime. This reader does not install a checkpoint, update a trust store, fetch CAW balances, accept a signed transaction or authorize a chain.

## Timing and source limits

* Use the earliest expiry across both 24-hour prior limits, 3,600 seconds from the common new starting slot and 1,800 seconds from its finalized slot. Subtract E. The boundary itself is expired.
* A proof packet has 90 seconds to complete. Its signature slot must follow reservation and cannot lie in the future relative to its recorded finish, including clock uncertainty. Signatures can involve overlapping committee members. Two signature slots establish order, not independence of the operators.
* Both starts must still be inside the occupied execution and beacon history windows. These checks use [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935) and [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788). Each path handles at most one outgoing committee boundary. For longer gaps, preserve the failure and investigate [historical continuity](HELD-CONTINUITY.md) separately.
* The clock limits here are local trial choices. [Light-client verification](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/) still requires an externally trusted point. Two addresses can belong to one operator. A single archived package cannot authenticate its own timeline.

## Evidence as of 26 December 2026 UTC

The four earlier timeline groups and the five new policy groups ran in a V8 harness. The new groups exercised 69 synchronous refusals and four damaged historical proof paths. They checked a constructed pair crossing a committee boundary on one path only. A separate command harness substituted the I/O and consensus readers to test order and pin handling. It refused 19 bad invocations. These controls cannot establish a successful independent run.

The recorded execution proofs for the 21 December control reproduced block 12,383,153, finalized slot 11,843,776 in the JavaScript state reader. The local station labels in that fixture are simulated. The [earlier public report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) appeared 7,494 seconds after the starting slot. That public timestamp is too late for this route. It says nothing about when the operator first saved their own copy.

In the 26 December historical comparison the first outside proof preceded the last checkpoint observation by 203 seconds. Comparing only with the later storage read would have implied 260 seconds. The timing check now preserves the first observation for this decision and the last proof time for the next segment. Rechecking those times kept the same expiry. Adjacent, overlapping and reversed samples are tested separately.

**Still open.** A clean execution of the new command with real local clients, both Go readers and independently held starts. A complete Node run and the new Linux chain through the older veto are pending. Report the exact revision, software versions, origin methods, shared controls, time uncertainty, ages, committee transitions, first disagreement and whether both operators recovered after a separately witnessed outage. Preserve dissent even when later attempts pass. Report only safe aggregates in [#82](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82) and [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). No real-fund or public testnet decision follows.
