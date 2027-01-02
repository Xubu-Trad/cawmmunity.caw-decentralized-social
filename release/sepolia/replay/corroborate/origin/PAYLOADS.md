# Could the same three execution stops hide a different middle?

[Compare a separately retained outside history](OUTSIDE.md). Check both block and state roots from before the cutoff through the new reservation. Every extra observation can stop the comparison. External capture is open.

[Two starting records](SEPARATE.md) · [Restart procedure](COLD-STARTS.md) · [Six consensus stops](PARENTS.md) · [Execution check](payload-line.mjs) · [Controls](payload-line.test.mjs)

**Extra rejection check on Sepolia. External run open.** This exercise checks an ordinary execution header at every block height between three observations. It needs no username, account, transaction list or storage lookup during the walk. It cannot establish control of a client, identify a witness or authenticate a first root. It supplies no evidence of a CAW deployment.

## Which facts must arrive first?

- **Before the outage**, A and B must already control their earlier independent starts, proofs, records and original fingerprints. Keep the [separate origin](SEPARATE.md) and [restart](COLD-STARTS.md) requirements. An old signed document handed over later is insufficient. The funded trial also needs ordinary pre-outage custody. This exercise never creates that custody.
- **After the witnessed cutoff**, compare the new target independently through both old starts, including the restart confirmations. Keep the original clock error E, target, expiry, sources, dependencies and disagreements. A new target has a new attempt. Never replace a failed line by a recent capture and call it the old attempt.
- **Before the later archive observation**, A and B each collect their own consensus and execution lines on separately administered clients. Wait more than twice E after the later restart confirmation to begin either capture. Both captures can run together. Allow at most 120 seconds each. Wait more than twice E after the latest of the four end times before the later archive observation. Keep both original lines local. A parent digest alone cannot stand in for missing bytes.

The 24-hour cap from each original start, one hour from the new starting slot and 30 minutes from the new finalized slot are upper bounds. The earliest expiry less E applies exclusively. These are conservative exercise limits, not an Ethereum weak subjectivity period. The concern with an old start is described in [Ethereum weak subjectivity](https://ethereum.github.io/consensus-specs/specs/phase0/weak-subjectivity/). Independent observation and a credible clock remain essential. Do not set a smaller E to rescue an overlap.

## What gets compared

1. Reopen all 18 original input pairs through both readers. Derive the six occupied consensus stops. Check both [beacon lines](PARENTS.md) by committed parent, including every occupied slot in the interval.
2. Order the three execution observations by finalized slot. Require distinct hashes and increasing heights. This restricted profile needs a payload in the slot immediately before each selected finalized boundary. A different relationship is **unsupported**, even if valid on chain. Begin with the independently obtained high block hash, height and state root. Rebuild each 23-field header hash and follow the exact parent at height minus one. Require each old observed hash at its retained height and slot.
3. For each payload, look up the beacon header at its actual slot. Require the execution header's [parent beacon block root](https://eips.ethereum.org/EIPS/eip-4788) to equal that header's parent. A beacon block can be present without its payload on this execution line. The [Gloas parent processing rules](https://ethereum.github.io/consensus-specs/specs/gloas/beacon-chain/#process_parent_execution_payload) describe the empty case. A skipped beacon slot and an occupied slot without a payload are separate counts. The latter count covers only the execution interval.
4. Compare both ordered height, slot and hash sequences by SHA-256 of compact JSON plus one LF. The two files have separate outside digests. Neither holder gets to outvote the other. Check the same target and ordering against the later archive before reporting any timely comparison. No report is a substitute input. These links check ancestry, without replaying transactions or verifying every bid, payload availability decision, proposer signature or committee transition. The existing light-client readers retain their own finality and rotation checks.

## Commands

Use Node 24 from this directory. Do the [beacon capture](PARENTS.md#collect-before-consulting-the-later-archive) on both stations. LOW and FIRST_HASH are the height and block hash at the **older** retained finalized point. HIGH and TIP_HASH refer to the new finalized execution point. FINAL_SLOT is the new finalized beacon slot. Source these values from the independently held records. Keep the middle point too. The offline verifier obtains it directly from the retained bytes.

Only run the corresponding station's line. Use the local execution RPC port on that machine. The clients should already be synced. The private folder must be owned by the station and mode 0700. Outputs are new absolute paths, mode 0600. Do not expose an RPC listener or place an external proxy on loopback.

~~~bash
set -euo pipefail
umask 077
node payload-fetch.mjs --loopback a "$EL_A" "$LOW" "$FIRST_HASH" "$HIGH" "$TIP_HASH" "$FINAL_SLOT" "$EXEC_A"
node payload-fetch.mjs --loopback b "$EL_B" "$LOW" "$FIRST_HASH" "$HIGH" "$TIP_HASH" "$FINAL_SLOT" "$EXEC_B"
~~~

The only requests are chain ID before and after, the finalized block before and after, and up to 704 blocks by the preceding verified parent hash. Both block calls request hashes in place of full transactions. Only header fields are retained. Moving finality, an incorrect response ID, unsupported client fields, redirection, a response over 1 MiB, missing data or a timeout ends this attempt. Keep a failure note and its time. Each execution file is bounded at 2 MiB, with independently parsed records of at most 4096 bytes. The reader rejects duplicate keys, truncation and reformatting relative to the retained digest.

Capture the two printed digests through separately witnessed paths. Verify the originals in isolation at each station. Keep the arrays and argument order from [parent comparison](PARENTS.md). The 18 restart pairs, two beacon pairs and two execution pairs precede all later archive data. Do not use the shorter mode if this one was agreed in advance.

~~~bash
walks=("$EXEC_A" "$PIN_EXEC_A" "$EXEC_B" "$PIN_EXEC_B")
unshare -rn node parent-held.mjs --execution current "$E" \
  "${complete[@]}" "${lines[@]}" "${walks[@]}" "${tip[@]}"
unshare -rn node peer-continuity.mjs current payload-starts "$E" \
  "${complete[@]}" "${lines[@]}" "${walks[@]}" earlier "${earlier[@]}" later "${later[@]}" until "${tip[@]}"
~~~

Use `historical` instead of `current` for a retrospective comparison. It still checks original timestamps. Never present that result as a fresh start. Post revision, platform, source relationships, UTC bounds, heights, counts, errors, conflicts and unrun steps in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Keep identities of private accounts, station paths, file contents, names, contact details and private pins out of the report.

## Reproduce with no public client

~~~bash
unshare -rn node --test --test-concurrency=1 payload-line.test.mjs
unshare -rn node --test --test-concurrency=1 separate-policy.test.mjs
unshare -rn bash -ec 'ip link set lo up && node payload-loopback.mjs'
~~~

26 December, in-memory JavaScript adapter. Five groups with 49 synchronous and 19 asynchronous refusals. Historical Sepolia height 12379341 carried the same parent root as the saved beacon header for slot 11839679. The simulated span across one committee boundary contained 253 beacon headers, four missed slots and 189 execution headers. Two occupied slots inside the payload interval had no payload on this line. Two matching rewritten histories failed on the retained middle block. Two matching chains with the wrong consensus parent failed as well. The eight policy groups passed with 160 synchronous and four asynchronous rejection assertions. A simulated transport checked 24 requests including 12 refusals. The file adapter rejected 30 altered argument or input cases with the earlier verifier stubbed. These last two are limited adapter results.

[WD-27 independently ran the expanded suite at 1a1d1316](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8086128820). The four consensus and five execution groups passed within 164 passes and 23 failed launches of Go. No live walk or new independent origin was reported. See the [revision counts](../REVIEW.md).

**Not run here** — native Node transport, Linux isolation, the complete Go-backed procedure, a new live observation, independent custody, a witnessed outage or funded recovery using this path. The fixture supplies no real committee rotation evidence. No public signing, transactions or deployment.
