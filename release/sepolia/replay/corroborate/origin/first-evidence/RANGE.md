# What if a provider stops serving the old state?

**1 January 2027 UTC · Historical public data only.** The [earlier timed comparison](README.md) remains incomplete. This is a separate question for a reader with two previously authenticated records. No request for holders, credentials, roles, archive records or proof of identity. The [independent recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is unchanged.

At about 00:01 UTC both public routes refused an extra storage proof at the [earlier block](publicnode-later.json) **12,451,951**. A diagnostic request on each route reported “distance to target block exceeds maximum proof window” (codes 4444 and -32099). These are local service observations, without an independent timestamp or signed error. They establish no permanent service limit. No replacement proof for that state is claimed. This is one reason to retain ordinary proofs while available.

From 00:02:00 through 00:02:26 a [separate public read](../history-range-download.mjs) kept responses for a later state. Every lookup follows from the public finalized slot. Each route saw all 64 storage keys over eight pages, with no selected row, older note, user name or role in the request. A public request can still reveal its origin and time to the service.

| Locally checked result | Scope |
| --- | --- |
| [PublicNode](publicnode-range.json) and [Lodestar route](lodestar-range.json) | Different signature slots 11,919,010 and 11,919,009, each with 454 participants. Same finalized slot 11,918,944 and linked execution block 12,452,070. |
| 32 parent lookups, each verified twice per route | JavaScript and Go with Geth agree on the two earlier occupied headers at 11,918,368 and 11,918,816. Both are from this operator. |
| Two stale timestamp words | At 11,918,912 and 11,918,240 the values were 98,292 seconds older than requested. No parent is inferred at either position. The other 30 lookups do not establish 30 occupied slots. |
| Strict four-position check | Both routes still stop with `HISTORY_GAP`. No refresh, filled gap, clock extension or change to a previous outcome. |

## What another reader can check

After the [offline preparation](../../REVIEW.md), from the corroborate directory, run

```sh
node origin/range-replay.mjs
node --test --test-concurrency=1 origin/history-range.test.mjs
```

Expect `PUBLIC_POINT_HISTORY_ONLY`, `HELD_POINTS_AGREE`, `strictWindow: HISTORY_GAP`, `originalOutcome: INCOMPLETE` and five passing tests. The public reader first reconstructs the earlier trust path and follows both later signatures. The [two implementations](../history-range.mjs) independently check the history account and all proved values under the signed state. As [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) records parent roots at child times, a valid timestamp still needs an independently retained occupied header at the selected position. A verified stale timestamp yields a missing lookup. A missing or invalid proof stops the comparison altogether.

The [point comparison](../history-range.mjs) requires the complete list of selected pins from outside the proposed history. It never chooses the matching subset. Missing selected evidence stays incomplete. A conflict stays a conflict even if another selected file is missing. Both complete lists of proved lookups must agree. The caller must authenticate the selection and retain it separately. No local program can establish that the caller did this, that an independent operator was involved or that all other history is available. The public replay cannot authenticate an initial checkpoint or reopen the funded trial.
