# Can both holders reopen the starting points after a restart?

[Check every parent across both starts](PARENTS.md) · Both operators can follow the later finalized root through all six retained points. A missing parent or conflicting observation stops the comparison. External capture remains open.

[Inputs and capture](SEPARATE.md) · [Station commands](cold-starts.mjs) · [Checks](cold-origins.mjs) · [Tests](separate-policy.test.mjs) · [Older peer comparison](HELD-CONTINUITY.md)

**Open exercise.** A and B already hold different Sepolia starts. Each saves a receipt, restarts their own verification guest, checks the older bytes again and keeps the new receipt with a witness before the agreed cutoff. After the cutoff, both guests independently compare the same newer target. The later archive must have been observed **after both confirmations**. One missing confirmation stops the comparison.

This exercise is separate from the funded username trial. Nobody needs to send a name, archive, account detail or secret to the other side. No shutdown of public infrastructure is requested. Only restart an isolated verification guest you control. Neither side executes anything from the evidence directories.

## Before the cutoff

Follow [setup](../REVIEW.md) and [the two starting records procedure](SEPARATE.md#agree-on-custody-before-starting). Record the actual trust path, shared infrastructure, clock uncertainty, source of each reference, original receipt time and who witnessed custody. Meet the existing receipt and maximum-age conditions. Check the hashes through a separate channel before mixing evidence. Agree on the policy bytes in advance. Agreeing on a target supplied only by the history provider does not establish its origin.

Use Linux with Node 24, both Go readers and the pinned dependencies already installed, a separate private working directory for each operator, mode 0700, and new absolute output names. Run in the origin directory. E is an integer upper bound on clock error, 1 to 60 seconds. Use the larger bound for both sides. Set file names and hashes privately. Keep PIN values and files in separate custody. Do not paste private material into issue comments.

~~~bash
set -euo pipefail
umask 077
prior=("$POLICY" "$PIN_POLICY" "$PEER_A" "$PIN_PEER_A" "$PRIOR_A" "$PIN_PRIOR_A"
       "$PEER_B" "$PIN_PEER_B" "$PRIOR_B" "$PIN_PRIOR_B")
# Run only your own line on your isolated verification guest.
unshare -rn node cold-starts.mjs record-a "$E" "${prior[@]}" "$ARRIVAL_A"
unshare -rn node cold-starts.mjs record-b "$E" "${prior[@]}" "$ARRIVAL_B"
~~~

Exchange only the necessary public evidence and the small private receipts. Witness and keep their fingerprints before restarting. Use the two sides' original files in A, B order. Restart the guests. Restore the variables from your own records. Do not use a new guest ID as a substitute for actually checking the old files. Leave more than twice E between the later arrival and either restart receipt.

~~~bash
arrivals=("$ARRIVAL_A" "$PIN_ARRIVAL_A" "$ARRIVAL_B" "$PIN_ARRIVAL_B")
# A and B again run only their respective commands.
unshare -rn node cold-starts.mjs restart-a "$E" "${prior[@]}" "${arrivals[@]}" "$REOPEN_A"
unshare -rn node cold-starts.mjs restart-b "$E" "${prior[@]}" "${arrivals[@]}" "$REOPEN_B"
~~~

Both sides must keep the two reopened receipts and confirm the digests with the witness. A reused Linux boot fingerprint on either side disqualifies this round. A new fingerprint by itself proves neither a restart nor separate control. Keep raw boot identifiers private. The receipts contain a fingerprint scoped to the agreed policy, never the identifier itself. Keep the verified guests intact until both comparisons finish. A further guest restart requires a fresh round. Allow more than twice E between both restart receipts and the witnessed cutoff. If either station missed a step, preserve the attempt as incomplete.

## After the cutoff

Collect and independently verify a new finalized slot and root. Use the four observations, common reservation and different signed returns from the [outside procedure](SEPARATE.md#commands-in-the-origin-directory). The same `outside` array contains all twelve file and digest pairs. Keep the original order. Witness the expected finalized slot and root independently. Leave more than twice E after the last signed observation.

~~~bash
reopened=("$REOPEN_A" "$PIN_REOPEN_A" "$REOPEN_B" "$PIN_REOPEN_B")
bundle=("${outside[@]}" "${arrivals[@]}" "${reopened[@]}")
tip=("$FINAL_SLOT" "$FINAL_ROOT")
unshare -rn node cold-starts.mjs confirm-a "$E" "${bundle[@]}" "${tip[@]}" "$CONFIRM_A"
unshare -rn node cold-starts.mjs confirm-b "$E" "${bundle[@]}" "${tip[@]}" "$CONFIRM_B"
~~~

Both stations recheck both prior packets, all four observations and both later signatures. Each must confirm on its own restarted guest. Exchange the files and independently witness the two final digests. A new process can repeat the comparison from the private inputs, without a network or receipt from an earlier successful comparison.

~~~bash
complete=("${bundle[@]}" "$CONFIRM_A" "$PIN_CONFIRM_A" "$CONFIRM_B" "$PIN_CONFIRM_B")
unshare -rn node cold-starts.mjs current "$E" "${complete[@]}" "${tip[@]}"
~~~

For the [older peer veto](HELD-CONTINUITY.md#separate-operator-procedure), plan for a third distinct signature. Wait more than twice E after both confirmations **before the archive's first observation**, while the target is still finalized. A later storage check cannot repair an earlier observation. Set the earlier and later arrays as in the peer procedure.

~~~bash
unshare -rn node peer-continuity.mjs current cold-starts "$E" \
  "${complete[@]}" earlier "${earlier[@]}" later "${later[@]}" until "${tip[@]}"
~~~

The comparison reopens the evidence and checks all 18 digests before access to the older path. Its expiry is still the earliest of both previous 24-hour windows, one hour from the new start and 30 minutes from the finalized slot, reduced by E. A restart cannot extend it. Equality is stale. Use `historical` to investigate an old attempt offline. Preserve conflicting or missing inputs and the first failing stage. No fallback to a single station.

## What to report

Report the source revision and tools, age at receipt, age when both confirmed, expiry, rotations, any shared dependencies, whether the witness held the digests before each transition, discrepancies and earliest failure in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Keep all receipts and machine details private. A colluding recorder could fabricate station metadata and clocks or operate multiple guests. Neither operator identity nor the original trust decision follows from these files. No chain choice, signing, release or public activation follows.

The 26 December JavaScript exercise ran eight policy groups with 133 synchronous and four asynchronous rejection assertions. It also ran four existing peer groups. A separate in-memory command exercise using simulated clocks, files, guest identifiers and substituted reader responses checked the transition to historical replay and 63 rejected attempts across both commands. These are control checks. No live independent restart, native full run of this extension or external sign-off is recorded here.

~~~bash
unshare -rn node --test --test-concurrency=1 separate-policy.test.mjs peer-continuity.test.mjs
~~~
