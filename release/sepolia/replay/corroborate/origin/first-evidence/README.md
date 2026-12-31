# The earlier readings survived. The comparison stopped.

**31 December 2026 UTC · Incomplete public software check.** No proof packet completed. No starting point was accepted. [Independent funded recovery stays on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). No new participant action, private observation, archive transfer or role is requested.

| Stage | UTC | Observed here |
| --- | --- | --- |
| [Plan](selection.json) | 23:10:06 | One pair, slots 11,918,720 and 11,918,784. The cutoff was 23:33:45 exclusive. |
| [Earlier observation](beacon.json) | 23:18:30 | ChainSafe reported finalized epoch 372460. Its checkpoint corresponded to the selected epoch, 870 seconds after the boundary. |
| [Later observation](execution.json) | 23:30:28 | Two finalized dRPC reads agreed on Sepolia execution block 12,451,924 at slot 11,918,783. The block hash checks against the header. |
| [Public proof stage](incomplete.json) | Stopped by 23:31:35 | The PublicNode response failed the client check at the fourth bootstrap lookup, index 3. The client required status 200 and absent content encoding. It did not record which condition failed. The proof set, other lookup results and provider status code are unavailable. |
| Outcome | Before cutoff | Incomplete. No substitution, moved deadline, source change or retry. |

The [execution observation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/e6d8cf63c7e0309e1e9a664e6dbcc6e37b07bf22) was recorded before the proof stage. No private slot or name was sent to dRPC. The [collector](../first-sample.mjs) requested the complete four-position batch. Its stack reported index 3 in route 0, outside the selected row at index 1. We cannot infer the requested root or a skipped slot from that error. The original response bodies were unavailable after the stop. A matching file left behind would not prove completion either.

## What the public test can establish

[One selection](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/1a164754439fab133b1fe4026dda80cdb20f33c7) preceded all three stages. [The initial observation and reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/00c3c8c293f82fa22a33ff4d7d461e389a2435bf) were on the review branch before the finalized execution query. Times below are local UTC records with a 15-second bound, without outside clock attestation. The cutoff applies to this software check only.

The initial live response came from the pinned ChainSafe beacon route. It omitted the execution optimism field. That missing flag is allowed for this public diagnostic only. The Lodestar proof route also uses ChainSafe. A second endpoint and a different execution service cannot demonstrate separate authentication, upstream control or custody. These requests ran in one environment. The root, public packets and local clock claims must never be reused as a newcomer's trust anchor.

The original failed comparisons remain incomplete. In particular, the later [skipped-slot diagnostic](../rejoin/README.md) does not establish why the earlier read stopped. No replacement for that slot is claimed.

## Reproduce the observation checks offline

Follow [the preparation instructions](../../REVIEW.md) first. From the corroborate folder, disconnected, run the two commands separately.

```sh
node origin/first-evidence/replay.mjs inputs
node origin/first-evidence/replay.mjs result
```

The first command checks the four pinned files and recomputes the execution hash. Expect `HISTORICAL_INPUTS_ONLY` and `proofAccepted: false`. The second deliberately exits 2. No historical replay can prove the original timestamp or supply a missing observation. The [offline reader](../FIRST-USE.md) is a separate research path.

## What the later records show

The [stop was recorded](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/527b67a46d1d49d22a1dc52f03f813b670440e96) separately. Two later checks leave it in effect.

1. From 23:34:05 to 23:34:14 UTC a [public history query](../first-history.mjs) used the saved execution hash. Both readers reopened the [four parent lookups](historical.json) from the state of block 12,451,924. The second matched the earlier beacon reading at slot 11,918,720. Lookup four, at 11,918,656, referred to a header at 11,918,655. The timestamp for a child can point to a parent before the requested slot. A header must establish that a slot was occupied. This finding cannot identify the failed HTTP response.
2. From 23:36:36 to 23:36:59 UTC a [different comparison](../later-sample.mjs) recorded a later signed state at slot 11,918,816. The [first route](publicnode-later.json) and [second route](lodestar-later.json) supplied signatures at 11,918,882 and 11,918,881 with 441 and 454 participants out of 512. The [reader](../first-cross.mjs) rechecks a retained local observation at 11,918,368 through two previous committee changes. From that earlier trust assumption, both JavaScript and Go checked the signed update and the linked parent execution block 12,451,951. They verified the saved block and its immediate child from two authenticated block hashes, their headers and their parent link. The three overlapping parent lookups agree.

The [parent-root history](https://eips.ethereum.org/EIPS/eip-4788) and the [execution block history](https://eips.ethereum.org/EIPS/eip-2935) answer different questions. The former ties the earlier beacon reading to the saved execution state. The latter places that execution block in a later chain under the retained starting assumption. Neither authenticates the initial source or the time of the observation. A [recent trusted starting point](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) is still required. Two implementations on this machine count as one operator.

After the same offline preparation, from the corroborate folder, run

```sh
node origin/first-archive.mjs
node origin/first-cross.mjs
node --test --test-concurrency=1 origin/first-use.test.mjs origin/first-cross.test.mjs
```

Expect `HISTORICAL_LINK_ONLY`, then `POST_CUTOFF_SIGNED_HISTORY_ONLY`, and 22 passing tests. Both reports retain `originalOutcome: INCOMPLETE`, zero external confirmations and no release authority. Tests cover disagreement, missing records, wrong clock order, proof substitution and a different committee. No online refresh, saved trust change, wallet, participant file or operator contact is part of this replay.
