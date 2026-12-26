# Can an old outside observation disqualify a replacement Sepolia history?

[26 December update](ROTATION-FIVE.md) · Check that an earlier execution proof still appears after a fifth committee change. A repeated update cannot count twice.

[Check every parent across both starts](PARENTS.md) · Both operators can follow the later finalized root through all six retained points. A missing parent or conflicting observation stops the comparison. External capture remains open.

[Two different starting records](SEPARATE.md) · A stricter operator exercise with four local checks, a common reservation and two distinct finality updates. External run pending.

[Setup and exact test counts](../REVIEW.md) · Install dependencies in `integration/local-console` before opening the checkpoint tests. A missing Go reader leaves the comparison incomplete.

**The historical trace still replays.** The new reader starts with a root [WD-27 published on 21 December](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) and reaches the same December 26 state as the [long path](REOPENED.md) without asking for the original 35 period files. A valid prefix ending too early is also a failure. **Current trust and independent custody remain unproved.**

[Reader](peer-continuity.mjs) · [Superseded comparison](reopened/held-compare.json) · [Trace without a recent observation](reopened/held-trace.json) · [Tests](peer-continuity.test.mjs)

## Reproduce on a disconnected machine

Start in release/sepolia/replay/corroborate. Use the [same locked dependencies](HOLDER.md), Linux network namespaces, Node 24.20 and Go 1.27.5 with the module cache already present. The launcher unsets HISTORY. There is no online mode and no CAW contract or wallet is involved.

~~~bash
set -euo pipefail
export GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
unshare -rn bash origin/peer-example.sh trace | cmp - origin/reopened/held-trace.json
unshare -rn bash origin/reopened-example.sh uncertain
unshare -rn node --test origin/peer-continuity.test.mjs
unshare -rn bash -ec 'ip link set lo up; exec node --test --test-concurrency=1 *.test.mjs origin/*.test.mjs'
(cd ../onboard/chain && unshare -rn go vet -mod=readonly ./...)
~~~

**Time correction.** The former `compare` command now refuses its [14-second sample](ROTATION-FIVE.md#when-can-an-observer-use-a-signed-update). The `uncertain` command requires that precise refusal after both readers run. The original 26 December comparisons completed with no archive requests. All 162 tests passed, including five new tests, and go vet passed. A missing or duplicated transition, trailing packet, changed prior execution hash, incorrect committee count, switched proof, overlapping clocks or wrong terminal root must fail. The age test checks a second before the limit and at the exclusive limit. The current mode rejects a public control even during the time window.

## What the records support

| Sepolia point | What the new reader checked |
| --- | --- |
| 11,840,320 | Reported starting beacon root. The GitHub comment appeared 7,494 seconds after that slot. That is a publication time, with an illustrative 15-second margin. The other person's trust time, machine and private checkpoint were unavailable. |
| 11,840,384 | Rechecked the reported signed root and execution hash at block 12,380,003. The previously recorded state proves links to both older beacon roots and the execution block. |
| 11,843,488 | Last signed point before the gap. Both readers verify it directly from the reported root. |
| 11,875,552 | 32,064 slots later. Four committee transitions, minimum 478 participants, 481 on the tip. Five execution headers link the two observations. No intermediate paired storage sample is claimed here. |
| 11,875,648 and 11,875,744 | Two subsequent paired observations. Each uses four proofs, comparing the earlier block hash, timestamp and beacon root in the newer state. The final execution block is 12,412,842. |
| Outside comparison | A separate public control from 11,875,680 yielded signature slot 11,875,809. The longer history yielded 11,875,810. Both bound the same finalized beacon, execution hash, height and state root. This earlier result is superseded. The last storage observation was 1,054 seconds after the finalized slot. Its comparison window expired at 00:18:33 UTC on 26 December. |

The reader recomputes [the earlier proof](HOLDER.md) before accepting any successor. It verifies each outgoing and incoming committee with the JavaScript reader and Geth. Geth receives the last computed slot and root, the bootstrap, ordered raw updates and signed tip. The new **--held-span** option accepts only two through four rotations. The earlier **--held-root** path still rejects long jumps. Both execution readers bind the prior beacon header and its execution parent, the signed head and the execution ancestry path. The original record may still carry older redundant packets. Their presence supplies no trust. Neither the published success summaries nor the old period store are inputs.

For background see [Ethereum light client processing](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/), [execution block history](https://eips.ethereum.org/EIPS/eip-2935) and [beacon roots](https://eips.ethereum.org/EIPS/eip-4788). Matching two providers can expose a disagreement. It cannot establish [weak subjectivity](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) or prove the operators are independent.

## Separate operator procedure

If each operator has both kinds of Ethereum client, [the local entry path](LOCAL-ENTRY.md) checks the first proof without a hosted origin or header service. The procedure below retains the earlier two-observer option.

1. Keep the prior report, authenticated receipt time and historical proof pins outside the replacement archive. Get a recent root from two independently operated, already synchronized local consensus clients. Document how each client was initialized and any shared hosting, checkpoint source, administrator or clock. If both rely on one origin, report the dependence. The operator must establish all of this outside the software.
2. [Reserve the two local observations](ADVANCE.md#before-touching-an-archive) and their independently retained digests **before** selecting a replacement source. Obtain the exact expected finalized slot and root separately. Recheck the short signed proof as shown in [the outside comparison](REOPENED.md#a-new-operator-run). Use its **outside** array. A trace or public control is historical only.
3. Declare the expected list of directories and their separate pins. Each directory needs the choice and checkpoint layout from the [existing recorder](REOPENED.md). The reader can verify a retained chain without the original collector. Creating a brand new long-path witness with that collector still has its own prerequisites. A long jump is an explicit **gap**. Each short step must have an independently held storage fingerprint. A gap must end in a paired step, never another gap. Keep 2–10 steps and at most two gaps. A storage failure is not permission to rewrite a paired step as a gap. This reader refuses an indirect signed tip and requires the original parent and child relationship. Preserve a refused round separately.
4. Disconnect before reading the archive. Supply the earlier three independently pinned files in the format used by [the direct reader](HOLDER.md). Use a clock uncertainty from 1 to 60 seconds, with evidence. The following is a command template for a **new** trial.

~~~bash
earlier=("$PEER" "$PIN_PEER" "$RECEIVED" "$SHORT_HISTORY" "$PIN_SHORT_HISTORY" "$OLD_STATE" "$PIN_OLD_STATE")
later=("$LONG_STEP" "$PIN_LONG" gap "$PAIR" "$PIN_PAIR" "$PIN_STORAGE")
unshare -rn node origin/peer-continuity.mjs current two-clients "$ERR" \
  "${outside[@]}" earlier "${earlier[@]}" later "${later[@]}" until "$FINAL_SLOT" "$FINAL_ROOT"
~~~

A recent comparison needs the two earlier client records, their reservation, two distinct signed observations of exactly the requested target, unambiguous order and completion strictly before the earlier of the one-hour starting-root and 30-minute finality limits, less clock uncertainty. Those limits are conservative trial policy. A stale diagnostic never resets the clock. The older peer statement can only rule a history out.

Report the revision, observation ages and origins, public heights, earliest failure, clock uncertainty, common dependencies and any conflicting histories. Never send keys, endpoints, private pins, account records or selected names. A successful match is conditional on the caller's independently chosen roots. It cannot authorize a public release.
