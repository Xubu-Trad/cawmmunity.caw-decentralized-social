# Did another operator see the same chain before anyone asked the archive?

[Record a header](outside-note.mjs) · [Check the outside history](outside-ledger.mjs) · [Restart both readers](COLD-STARTS.md) · [Execution walks](PAYLOADS.md) · [Volunteer](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

**Strict optional comparison. Outside operation remains open.** An archive can offer a self-consistent history. A person who already knows which chain they follow can veto it using records they held before the outage. They need no account details. The observer has no signing authority, fee or privileged contract role. Any participant can independently repeat the check.

The two original operators, both restart records, the two distinct signed finality observations, the JavaScript and Go readers, the consensus and execution ancestry checks and the later archive comparison remain necessary in this mode. A third observer adds a reason to stop. No endpoint vote can create initial trust. Read [Ethereum's weak subjectivity guidance](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) before choosing a starting point.

For an actual origin packet, use [the standing client path](STANDING.md) from the start. It requires a retained proof and both later history readings. You cannot add them retroactively to an earlier log.

## A useful negative result

On 26 December 2026 UTC I matched **both** the state root and the full beacon block root in a historical [Sepolia checkpoint listing](https://checkpoint-sync.sepolia.ethpandaops.io/) at slot 11843488 with the [previously retained finality update](holder-check/short-path.json). The [test](outside-ledger.test.mjs) recomputes the root from the five SSZ header fields. The slot time was 21 December at 12:17:36 UTC. The listing was already more than four days old and ethPandaOps was already a [declared dependency](holder-check/thirteen/choice.json). It supplies **no new independent source or live starting point**. The listing can roll away. The test contains the transcribed public values and verifies the saved update, without trying to prove when or from whom the values were received.

## Obtain the reference independently

1. Before selecting the first slot, agree on an observer with an independently operated, already synchronized client. Privately record how they know its origin, trusted start, last continuity check, sync provider, client dependencies, operator and clock. Preserve the underlying material. Identify the observer through a pre-existing channel independent of the data delivery path. Compare all shared dependencies with both stations, the builder and archive. An unknown dependency stays unknown and stops any independence claim.
2. Use the same opaque control identifiers as the [two-station policy](SEPARATE.md). Reusing any station control, archive control, initial record or held checkpoint digest in the outside list fails. Inventing different identifiers for one operator would make this check meaningless. Select either `continuing-client` or `previously-held-client` to describe the origin. Keep the hashes of two separate private records in **ORIGIN** and **CHANNEL**. Use full lowercase SHA-256, without the 0x prefix. Each input record should contain a private random identifier to discourage guessing. Do not include keys or credentials.
3. Use the same independently estimated UTC error **E** in seconds (1–60) everywhere. Use a disconnected Linux guest, Node 24, absolute paths and a private 0700 directory. Set **CONTROL_IDS** to the array of 1–32 distinct dependency digests agreed above. Record each printed SHA-256 outside that directory **before** the next observation. Retain all revisions.

~~~bash
set -euo pipefail
umask 077
unshare -rn node outside-note.mjs begin continuing-client "$E" "$ORIGIN" "$CHANNEL" \
  "${CONTROL_IDS[@]}" "$INITIAL"
~~~

4. The observer retains a normal finalized header response from their own synced consensus client, including the canonical and finality flags. Take the complete **slot**, **beacon block root** and **beacon state root** through the independently authenticated channel. Use those 0x-prefixed values below. Do not fill them from the archive, command output or the same header file. Keep an original private record of this readback and its SHA-256 **STATEMENT** for each step. The source of the transferred header file and its exact **HEADER_SHA** can be different. **PREV** is the last outside log, initially **INITIAL**. **PREV_SHA** is the independently saved digest for it. **NEXT** must be new.

~~~bash
unshare -rn node outside-note.mjs keep "$PREV" "$PREV_SHA" "$HEADER" "$HEADER_SHA" \
  "$STATEMENT" "$SLOT" "$BEACON_ROOT" "$BEACON_STATE" "$NEXT"
~~~

The command stamps the local receipt time, recalculates the SSZ root and binds the full response, statement identifier and previous record. It does not verify the human channel, the proposer signature, someone's hardware or the time source. No arbitrary input date is accepted at capture. Use a fresh private output each time. If a write or its readback fails, preserve the entire failed attempt.

## Timing and disagreement rules

* The log starts before the oldest selected starting slot. Retain **both starting and finalized headers** for each of the two older observations in order. They are two epochs apart within each pair. Save the exact file ending at the second old finalized slot as **PRIOR_LOG**. Preserve **PRIOR_SHA** through a separate channel **before** cutoff. The archive never supplies this pin.
* After the observed cutoff, add at least the new starting header and the new finalized header. The final receipt must precede the reservation of the new target. Plan time for actual finalization, transfer and channel confirmation. A missed boundary requires a fresh attempt. Save **FULL_LOG** and retain **FULL_SHA** independently. Retain extra epoch observations when available. Every one must appear on both walks. The full comparison permits 6–25 observations within the [768-slot bound](PARENTS.md). It verifies the complete earlier prefix byte for byte.
* Receipt observations use strictly increasing, occupied epoch boundaries and nonoverlapping UTC intervals. Receipt time plus E must be **less than** slot time plus 1,800 seconds. Historical mode preserves the original receipt checks. Neither a restart nor a later observation refreshes any of the [existing expiries](PAYLOADS.md). These are local exercise limits.
* If a root, header, genesis, source relationship, clock, selected history, intermediary observation, original evidence or declaration conflicts, log the first disagreement privately. Do not drop a row or switch to a shorter check to produce a pass. An unavailable observer is **INCOMPLETE**. No substitute operator can re-create earlier custody retrospectively.

Use the arrays from [execution walks](PAYLOADS.md#commands). Check the 24 path/digest pairs offline before opening the later history. The later reader repeats all the checks from raw bytes. A summary file is never an input.

~~~bash
outside=("$PRIOR_LOG" "$PRIOR_SHA" "$FULL_LOG" "$FULL_SHA")
unshare -rn node parent-held.mjs --outside current "$E" \
  "${complete[@]}" "${lines[@]}" "${walks[@]}" "${outside[@]}" "${tip[@]}"
unshare -rn node peer-continuity.mjs current outside-starts "$E" \
  "${complete[@]}" "${lines[@]}" "${walks[@]}" "${outside[@]}" earlier "${earlier[@]}" \
  later "${later[@]}" until "${tip[@]}"
~~~

The additional period count is arithmetic. The original readers check actual rotation and finality. A historical comparison or a timely local result cannot authorize a release. Report software revision, role, shared sources, receipt ages and error, failures, omitted checks and objections. Never publish the control register, private channel records, challenge, pins, paths, usernames or local packet contents.

## Reproduce without a public network

Follow [setup](../REVIEW.md). Run from this directory.

~~~bash
unshare -rn node --test --test-concurrency=1 outside-ledger.test.mjs outside-note.test.mjs separate-policy.test.mjs
~~~

26 December 2026, isolated JavaScript test adapter. Four ledger groups, one command group with simulated storage and clock, and eight existing policy groups passed. The first adapter attempts lacked a path operation and compared object insertion order. I corrected the adapter and repeated those tests. An invented 384-slot span covered 382 occupied headers, three skips, a committee boundary and two extra checks outside the six mandated slots. Both walks rejected a missing observed slot. The historical proof case reopens Sepolia data with illustrative station labels. It rejects a receipt 7,494 seconds after the starting slot. No new live committee, native process run, Go execution, external custody or full end-to-end recovery is established by these controls.
