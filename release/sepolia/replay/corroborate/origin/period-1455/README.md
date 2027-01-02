# Can a reader identify the next committee before it takes over?

**Public software observation, 31 December 2026 UTC.** [Independent archive recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains on hold. There is no appointment, private handoff, participation request or archive exercise here. All public network requests use ordinary Sepolia data. No transactions.

## What we knew before period 1455

The [two earlier public records](../first-evidence/README.md#what-the-later-records-show) at slots 11,918,368 and 11,918,816 were retained locally. They share a trust history. The [outgoing record](outgoing.json) was read from 23:44:59 to 23:45:01 UTC, while period 1454 was active. Both services supplied **the same signature** at slot 11,914,192 with 454 participants. This is one update, regardless of how many services deliver it.

A preliminary probe assuming the first slot of period 1454 stopped. The services actually returned a finalized header at 11,914,112, 92 epochs into the period. The original reader still requires the first boundary. This separate check uses the older update only to prove keys. It cannot move a checkpoint backwards or select a new head.

| Committee | Expected root before the change |
| --- | --- |
| 1454 | `0x9b25c83f6952ec5d236394f0dcbdd3a7235eb797cfadcbcfabdb38565aab65b3` |
| 1455 | `0x92f1c6560350741e8531133d79fea89e9f668106e4aafacb434820ac1fd92775` |

The [JavaScript reader](../turnover-guard.mjs) verifies the current committee and checks that a node in each retained branch commits to the next committee together with the parent execution hash. The [Go reader](../roster/verify.go) independently reconstructs a proof of the next committee at each state root using Geth. Both verify the parent execution hash in the header. See the [Gloas state layout](https://ethereum.github.io/consensus-specs/specs/gloas/beacon-chain/#beaconstate) and [light client header](https://ethereum.github.io/consensus-specs/specs/gloas/light-client/sync-protocol/). This check is specific to that fork on Sepolia.

## One preselected comparison

[The saved selection](plan.json) fixes the following criteria before either new observation. Only the public chain is involved. The [earlier stopped comparison](../first-evidence/README.md) stays incomplete.

1. Observe the finalized beacon checkpoint at slot 11,919,360, the first slot of period 1455. The beacon source is ChainSafe. A skipped start, wrong epoch or optimistic response stops the check.
2. Later, without asking for that root, read the finalized execution block twice from dRPC. Require the same height and the same recomputed block hash at both reads. The expected execution slot is the immediate occupied predecessor of slot 11,919,424, at distance one or two.
3. Only after both observations, take a fresh pair of light client updates through the PublicNode and Lodestar routes. Require over 30 seconds between observations and before proof acquisition, allowing 15 seconds of uncertainty on each side. Follow both routes' entire four-position history. Require the actual header for every position and the full bootstrap for every occupied position. A missing parent, missing required response, substituted slot or disagreement stops the comparison. Never send a selected note or name.
4. From each proof, independently derive the beacon parent from the observed execution state and reopen it under signed finality. Require the exact occupied start and the same final state on both routes. Compare the incoming roster against both prior states. Verify the same signed change and later signatures with Geth starting at each old point. Stop for any disagreement or incomplete check. No replacement service, moved start or retry.
5. Finish before **1 January 2027 01:41:45 UTC** exclusive, 1,785 seconds after the first slot. Any later replay is historical. A missing outcome stays incomplete.

The Lodestar beacon route overlaps with the first observation, all requests originate from one operator, and the local clock is unverified outside that operator. No public observation here supplies [independent initial trust](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). A newcomer needs an authenticated source outside the proposed history. A returning reader can reject a contradiction using their own prior records. Neither result proves archive availability.

## Recheck the earlier records offline

Follow [the pinned preparation steps](../../REVIEW.md), disconnect, and run from the corroborate directory.

```sh
node origin/period-1455/earlier.mjs
node --test --test-concurrency=1 origin/turnover.test.mjs
```

Expect `HELD_COMMITTEE_COMPARISON_ONLY` and the two roots above. The tests include changing the keys, the old header and the execution proof separately. No starting root is installed. No participant data is required.
