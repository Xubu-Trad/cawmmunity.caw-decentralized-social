# Follow every occupied block across both retained starts

[Also check every execution parent](PAYLOADS.md) · [Two earlier records](SEPARATE.md) · [Restart procedure](COLD-STARTS.md) · [Older peer comparison](HELD-CONTINUITY.md) · [Code](parent-line.mjs) · [Controls](parent-line.test.mjs)

**Optional stricter exercise, external run open.** An independently selected recent Sepolia finalized root commits to earlier blocks through the parent field. Ask each operator to walk back from that root using their own consensus client. A and B must each see the starting and finalized root of **both** older observations and the new pair on one continuous lineage. A retained slot missing from either chain stops the comparison. Two copies of the same provider's output do not establish who held a root.

## What the extra work rules out

Two different occupied blocks at a retained slot, a changed five-field header, a missing parent, a shortened walk and a changed finalized head all stop the exercise. Each decoded block header is hashed using the existing [SSZ reader](../../beacon/header.mjs). The next lookup uses its committed parent root. If no block was built between two linked headers, their slots need not be consecutive. A gap in the list **without a link** always fails. The two lines must have exactly the same ordered slot and root pairs. The digest covers compact JSON in newest-first order, followed by a newline.

The two signatures on the **finality updates** and the existing independent JavaScript and Go checks remain mandatory. The proposer signature text on a header is shape checked only. It does not contribute to the SSZ header root. The count of committee boundaries in a line is arithmetic. Committee changes are verified in the original readers. The header walk adds no trust in genesis, the first committee, the operators, clock accuracy or the people behind a node. Keep the original weak subjectivity evidence, client and checkpoint-source dependencies, witness record and any dissent separate. No new activity is authorized.

## Collect before consulting the later archive

1. Plan two different old starting slots on epoch boundaries. Both must have independently held records and a full before/after restart check. Keep the span from the older start to the **new final** between 256 and 768 slots. Allow for finality, the prearranged outage and all the original timing limits. A 384-slot synthetic example illustrates the ordering. It is never an input to a field exercise.
2. Follow [both restart confirmations](COLD-STARTS.md#after-the-cutoff) first. Use the exact same uncertainty E, independently witnessed target and local clients. A late receipt, moving target or expired origin invalidates this attempt. No falling back to the simpler command. Keep the failed run and start a separate round.
3. Wait **more than twice E** after the later confirmation. Each operator uses their own synced local Sepolia beacon API on their own trusted host. Do not expose this service or forward a remote provider. Use a Linux private output folder with mode 0700. Each station runs only its line below. OLDEST is the smaller of the two retained starting slots. FINAL_SLOT and FINAL_ROOT are from the separate confirmations. Use the origin directory throughout.

~~~bash
set -euo pipefail
umask 077
node parent-fetch.mjs --loopback a "$A_PORT" "$OLDEST" "$FINAL_SLOT" "$FINAL_ROOT" "$LINE_A"
node parent-fetch.mjs --loopback b "$B_PORT" "$OLDEST" "$FINAL_SLOT" "$FINAL_ROOT" "$LINE_B"
~~~

The online step accepts only a local IPv4 loopback port from 1024 to 65535. It issues one genesis GET, a finalized header GET, at most 768 parent GETs and a second finalized GET. No external hosts, credentials, username, wallet, executable attachments or redirects. Only point it at your own beacon client. It limits individual replies to 4096 bytes and the walk to 120 seconds. Each private output is a new file, maximum 1 MiB, never overwritten. A failed write may leave a partial file. Quarantine it. Never accept a failed command's result. Each holder and the witness keep the printed digest separately before continuing. Compare the two records privately without copying code or secrets from untrusted directories. Retain the acquisition times even when the next step fails.

4. On each isolated verifier, reuse the exact 18 file and digest pairs in `complete` and the same `tip` pair from the restart exercise. Append A's and B's observations in order. Check the witnesses' original digests, never trust pins packaged beside the files. Recompute both signed paths and the two parent walks **offline**. Capture and comparison are separate commands.

~~~bash
lines=("$LINE_A" "$PIN_LINE_A" "$LINE_B" "$PIN_LINE_B")
unshare -rn node parent-held.mjs current "$E" "${complete[@]}" "${lines[@]}" "${tip[@]}"
~~~

5. Wait more than twice E after the later parent capture before the later archive's first observation of the target. Keep the same slot and require the later distinct signed update. Use the [peer and archive inputs](HELD-CONTINUITY.md#separate-operator-procedure). The integrated command reads the 20 pairs before opening the earlier peer and later archive records. It does not accept the output of a successful comparison as proof.

~~~bash
unshare -rn node peer-continuity.mjs current parent-starts "$E" \
  "${complete[@]}" "${lines[@]}" earlier "${earlier[@]}" later "${later[@]}" until "${tip[@]}"
~~~

The earliest expiry wins. Restarting or collecting a new line does not refresh a retained reference. Replace `current` by `historical` in both **offline** commands to investigate a past attempt. Historical replay still checks the original times and order. It never confers current trust. An operator who controls both machines could fake two descriptions and clocks. Verification of the outside origin, custody and outage needs a separate witness. Post revision, tools, chain, time bounds, shared dependencies, headers, skips, boundaries, failure stage, discrepancies and unrun steps to [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Keep files, pins, boot details, private contacts and names off the public thread.

## Reproduce the controls

In the origin directory with Node 24, the first command needs only built-ins and the checked-in files. The second is a separate real loopback transport check with no connection to a beacon node. Follow [setup](../REVIEW.md) for the integrated tests.

~~~bash
unshare -rn node --test --test-concurrency=1 parent-line.test.mjs
unshare -rn bash -ec 'ip link set lo up && node parent-loopback.mjs'
~~~

On 26 December four groups ran with an in-memory JavaScript adapter. The public child at 11795233 linked to 11795232. The isolated finalized header at 11795296 could not bridge the missing parents. The reader also reproduced the saved root at 11875744. A generated 384-slot span linked 382 headers with three skips across one committee boundary. The six stops, missing blocks, disagreements, altered inputs, stale and reversed clocks, changed local tip and request limits are covered by 53 synchronous and 20 asynchronous rejection assertions. Thirteen additional simulated HTTP failures and 26 command-input rejections used test doubles. The eight separate policy and four earlier peer groups also ran in memory. Native loopback, the complete Linux suite, live parent capture, independent station control and any funded recovery through this path remain **unverified**.

[WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8086128820) subsequently passed the four parent and five execution groups at `1a1d1316`. The [complete run and 23 failures](../REVIEW.md) remain separate from any capture of a new checkpoint.
