# Could I reject a replacement archive with a receipt I kept myself?

**Historical Sepolia check · 26 December 2026 UTC.** Keep one earlier, independently obtained checkpoint outside the later archive. If the replacement omits that checkpoint, changes its execution state or stops there, the [returning reader](prior-stop.mjs) refuses it. A positive result still depends on the origin, custody and clocks. The two public routes had the same signing slot and finalized root. They count once.

[Earlier proof](rotation-five/earlier/origin.json) · [17th observation](rotation-five/seventeen/checkpoint/pki/receipt.json) · [18th observation](rotation-five/eighteen/checkpoint/pki/receipt.json) · [Trace without period files](rotation-five/trace.json) · [Prior checkpoint check](rotation-five/prior.json)

## When can an observer use a signed update?

A holder records the observation time and the maximum clock error **before** looking at the later archive. The [light-client rules](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/#validate_light_client_update) compare the signature slot with the local slot. Here the earliest plausible observation must reach the signing slot too. This conservative check is local to the comparison. Use the time in the signed sample, even if the storage proof finished later.

| Retained sample on 26 December UTC | Signing slot began | Recorded | Margin after subtracting 15 s | Decision |
| --- | --- | --- | ---: | --- |
| [First outside view](reopened/short/follow.json) | 00:01:48 | 00:02:02 | −1 s | Refuse. The original 16-point comparison is superseded. |
| [Earlier view of stop 17](rotation-five/earlier/follow.json) | 15:55:36 | 15:57:26 | +95 s | Eligible for the historical comparison. |
| [Second view of stop 18](rotation-five/later/follow.json) | 16:02:12 | 16:02:17 | −10 s | Refuse before reading the replacement archive. |

With an agreed 15-second error, 14 seconds fails and 15 seconds clears this one check. The upper age cutoff remains exclusive. Keep uncertain observations and report the refusal. Never tighten a clock estimate after seeing an outcome, change the saved times or promote an old result by replaying it. If the source clock is unknown, stop.

All five rows in the [retained trace](rotation-five/trace.json) passed the lower bound. The closest signed sample came 23 seconds after its signing slot began. These times cannot identify the operator, establish the first trusted root or prove custody.

## What happened

The original long replay started at slot 11,800,064. A separate, shorter reader used the value [WD-27 reported on 21 December](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) at slot 11,840,320. It rechecked the retained proof, four intervening committee changes after the interruption, then a fifth change into period 1450. The older report is an external reference for a **historical** check. Its origin, custody of the original file and time were not independently authenticated here.

| Observation | Finalized slot | Signing slot | Participants | Execution block | Age at paired storage check |
| --- | ---: | ---: | ---: | ---: | ---: |
| 16 | 11,875,744 | 11,875,810 | 481 | 12,412,842 | See [earlier run](reopened/held-trace.json) |
| 17 | 11,880,512 | 11,880,578 | 487 | 12,417,300 | 1,056 s |
| 18 | 11,880,544 | 11,880,611 | 487 | 12,417,332 | 988 s |

* At 15:57 UTC a separate public query started at slot 11,880,448. The first signed checkpoint at 11,880,512 was 902 seconds old when saved. The save happened 120 seconds before the corresponding archive observation. The same operator kept both. A 15-second clock uncertainty on either side still places the earlier acquisition first.
* An initial attempt at observation 18 stopped at the external agreement check. The check covers the root, epoch and status flags. We cannot infer which field differed. A fresh attempt under the same rules succeeded. No vote or majority fallback was used.
* The two public paths had **the same signature slot** at each common head. The [existing comparison](peer-continuity.mjs) refused the repeated update as additional confirmation. The 5-second sample now fails the time check first. Matching endpoint responses also cannot establish control of two clients.
* The [new check](prior-stop.mjs) asks a different question. Did the earlier state survive into a later, separately pinned history? First it reopens the earlier execution proof, header, bootstrap and signed update with the existing readers. It then checks the entire later chain, demands an exact earlier beacon root, execution hash, height and state root, and requires at least one subsequent paired observation with a later signature. The result records `countsAsAdditionalConfirmation: false`. A conflict is grounds to stop, regardless of how many providers agree.
* The terminal root was `0xfe42cd84e74b49c4b98b94f3177506cf3b2dbd075c67aa2d264125ed778b1317`. The local age cutoff, including uncertainty, was **16:18:33 UTC on 26 December**. The examples always run as history. Checking them tomorrow cannot make them fresh.

The execution paths use [beacon roots](https://eips.ethereum.org/EIPS/eip-4788) and [block hashes](https://eips.ethereum.org/EIPS/eip-2935) to check continuity. Signature checks follow the [light-client rules](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/). Neither removes the need for a reliable [starting checkpoint](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). The 1,800-second comparison bound is local policy.

## Repeat with the builder offline

Use the pinned Node and Go dependencies in [REVIEW](../REVIEW.md). Run from `release/sepolia/replay/corroborate`. The first three commands require no period archive, accounts or live sources. The third requires the precise clock refusal on the later observation. An unavailable second reader does not qualify as that refusal.

~~~bash
set -euo pipefail
unshare -rn bash origin/rotation-example.sh trace | cmp - origin/rotation-five/trace.json
unshare -rn bash origin/rotation-example.sh prior | cmp - origin/rotation-five/prior.json
unshare -rn bash origin/rotation-example.sh repeat
unshare -rn node --test --test-concurrency=1 history-check.test.mjs origin/prior-stop.test.mjs origin/peer-continuity.test.mjs origin/rotation-record.test.mjs
~~~

During packaging an older 16-observation result was found under a later file name. It ended at slot 11,875,744. The [operator output](rotation-five/long.json) was re-created from all 18 observations. A regression checks all four final paired steps against the short path, including the terminal block hash, root and the exact proof digests. Comparing the two saved reports alone does not verify their proofs.

For the long comparison use the separate [checkpoint-cases inventory](../../checkpoint-cases/periods.sha256). Set `HISTORY` to the real absolute directory. It must contain all 35 matching files. The earlier [onboarding set](../../onboard/periods.sha256) matches 34/35 but has seven updates in `1432.json`. This replay needs eight. Preserve both sets separately. Never substitute a digest calculated from the file being questioned.

~~~bash
unshare -rn node history-check.mjs "$HISTORY"
unshare -rn bash origin/reopened-example.sh rotation | cmp - origin/rotation-five/long.json
~~~

### One recorded frame, two bounds

This offline regression uses the original [15th observation](reopened/fifteen/checkpoint/witness.json) and the same verified 35 period files. The signature was recorded 23 seconds into its slot. Compare the exact edge with one second more uncertainty. This is a sensitivity test on a public sample. An operator must keep the bound agreed before capture.

~~~bash
unshare -rn node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import {verify} from './witness.mjs'
const dir='origin/reopened/fifteen'
const pin='25c9961c85753a58d4c8d7c46c01d019ef48712d2e66123a66d178de68baf8a8'
const read=e=>verify(dir+'/checkpoint',dir+'/choice.json',process.env.HISTORY,pin,false,e)
const row=await read(23)
assert.equal(row.signedSlot,11875648)
assert.equal(row.signatureSlot,11875713)
assert.equal(row.scope,'HISTORICAL_ONLY')
assert.equal(row.initialTrustEstablished,false)
await assert.rejects(read(24),{code:'ERR_ASSERTION',message:'signature time overlaps clock uncertainty'})
console.log('Observation 15 admitted at 23 seconds and refused at 24 seconds')
JS
~~~

## An actual outside run

Have each independent participant identify an authentic root and retain the source artifacts before the later archive. Exchange digests by an already authenticated channel away from that archive. Record clients, who runs each, shared upstreams, wall-clock source, uncertainty and who held the data before the stop. A signer count cannot answer these questions.

Use the [two-client reservation](REOPENED.md) for the earlier observation and the complete [three-station procedure](STANDING.md) for the later recovery. The required order for the additional check is below. Arrays contain private local file names and their retained digests. Use the same margin in both. Keep them off public issue threads.

~~~bash
# EARLY holds the two client captures and reservation, then the two policies,
# execution observation, header and signed follow-up, each with its digest.
# LATER starts with the complete standing evidence, then "earlier", the
# older trace inputs, "later", the paired steps and "until" with the expected tip.
unshare -rn node origin/prior-stop.mjs current two-clients "$ERR" "${EARLY[@]}" \
  against standing-starts "$ERR" "${LATER[@]}"
~~~

The earlier stop must have been acquired in its own window. The later path must pass all existing live checks, contain the earlier stop and complete strictly before expiry. Public examples, a missing prior digest, a shared source posing as two operators, uncertain timing or a dissenting root cannot clear the release gate. Do not combine these historical samples with a fresh run. Report the first point of disagreement and who could repeat the check without the builder. Outside custody remains open.
