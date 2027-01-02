# Can the older committee verify the proposed starting point itself?

31 December 2026 UTC · [Checkpoint research #115](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115) · Read only.

A newly supplied bootstrap can be internally consistent. This check asks whether the committee reached from a **previously retained** Sepolia root also finalized that exact header. The verifier derives the voting keys from that earlier root before comparing them with the committee in the proposed bootstrap. The current light client can still refuse to use the result.

The [independent recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is unchanged. No new instructions for holders, no collection, no meeting and no request for a public or private reply. All files under `direct-example` are public chain material or local measurements. Never replace them with a participant's files.

**Later observation on 31 December.** [With the original bootstrap absent](rejoin/README.md), the first live point at 11,918,368 verified against the previously retained public receipt. The later read for 11,918,432 stopped before saving a packet. The exact reason is unknown. The [separate historical proof](rejoin/README.md#what-the-later-signed-state-shows) showed the selected slot was skipped. No substitute was accepted. The earlier 21:17 comparison below keeps its original scope.

## What establishes trust

A returning reader has to authenticate the earlier root outside this code and retain its commitment before receiving newer evidence. A newcomer needs authenticated outside information from a separately controlled source. Copying the example, trusting its Git publication time, downloading from two servers or making two copies of one archive cannot supply that information. If the trusted starting point, its age, its custody, clock quality, or control of any required path is uncertain, stop. A conflicting finalized root needs investigation. There is no majority vote among URLs.

This follows Ethereum's [weak subjectivity guidance](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/), [light-client bootstrap](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/) and [Gloas header](https://ethereum.github.io/consensus-specs/specs/gloas/light-client/sync-protocol/) rules. The time limits below are conservative research limits for this software. They do not compute Ethereum's weak subjectivity period.

## How the direct check works

1. Bind the earlier period boundary, its root and the digest of its complete bootstrap to a previously retained receipt. Compare the local observation and the separate outside note before accepting any public packet. Require the existing control separation and time checks. Old and new committees are exactly two periods apart here.
2. For each path, verify the two committee transitions from the **earlier** keys. Check the finalized header at the chosen slot itself, including the finality branch, signature, participation and execution link. Require the derived committee to equal the committee proved at that state. The Go light client repeats the span from the same earlier root. JavaScript and Geth independently bind the execution header, including the immediate beacon parent. Both readers depend on the same prior trust decision.
3. Require the same finalized root, block number, execution hash, state root, branch data, parent and transition history. Routes can deliver different valid signatures over different attestations. Their agreement cannot establish separate operators or independent votes. A missing route, mixed observations, bad proof, future signature, late start or expired finish stops the check.
4. A later comparison still needs the [complete existing four-epoch check](COMMON-WINDOW.md). The direct stage makes **no storage query**. It cannot repair an old history cell, omit an adjacent epoch, replace a parent or convert one of the earlier refusals into a pass.

The prior root must be at a period boundary with the existing one-hour retention bound. Both recent observations precede the two public reads by more than twice the 15-second clock allowance on the private path. The first pair must fit into 90 seconds. Each signature must already be possible when it first arrives. Keep the original arrival, wait out the margin, then require the 15-second bound. The underlying attestation can predate the outside note. Only the later check requires an attestation after the recorded selection. The direct comparison must finish before the observed slot time plus 1,800 seconds less clock uncertainty. Public historical checks can run later but never produce a current result.

## First direct comparison on live Sepolia

The [public selection](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/5a66cf5e6c470ab0ffed54b03d939bbe05d64bf5) fixed the two earlier packet digests, the first reference and the later target before either later file was downloaded. The earlier chain was already available in [the historical crossing](ENTRY-CROSSING.md). The command rechecked its seven transitions, then used the retained period 1452 boundary to check two more transitions through 1454.

| Observation | Result |
| --- | --- |
| Reference from existing overlapping public sources | 21:04:58 UTC, slot 11918048 |
| Earlier public paths | PublicNode and Lodestar / Tenderly. Signatures at 11918132 and 11918113, 454 of 512 participants in each |
| Direct check finished | 21:10:33 UTC, age 1,257 seconds, before the 21:19:21 exclusive cutoff |
| Beacon root | `0x3db86cf3fc6852f2a9290b5f008035d9563db3d4c61ec86cfad2e1b11cb5b263` |
| Execution block | 12451262 · `0x01e8597e19014c554f2eba1ffe7eb3c0ff160c56d4b262ee523882d66c337808` |
| State root | `0x981de22eca049dadcf0f22c46383ffa47b27fcc602337e13792904201d5d5b99` |
| Public selection read back | 21:08:22 UTC. Later target fixed at 11918112 |
| Outside confirmations | Zero |

One signature slot was earlier than the reference observation. It authenticates the same finalized header relative to the earlier keys. It does not date the reference. The two routes have overlapping sources and both checks were run by one operator with a local clock. This is a public software comparison. There is no independent starting checkpoint, separate custody or release decision here.

## Did the preselected later check succeed?

**Yes, relative to the earlier public example.** The local observation finished at 21:17:44 UTC, 97 seconds before the tighter direct cutoff. It supplies zero outside confirmations.

* Both public downloads started at 21:15:48 UTC, after the first comparison. The last ended at 21:16:11 UTC. Both paths delivered the **same** signature at 11918178 with 454 participants. Count one signed update here.
* The specified +64 return at **11918112** finalized root `0x2709e040ed4339aa4857fc41821a123bab5d692801907ea8ae9e1aa1f37ab70c`. The linked execution block was 12451322 with hash `0x072d35a0e5644711c83f93aeff89ace753ff446fb1a1c660063f6007d9f636d7`. Both paths included the immediate parent at 11918111 on the first download.
* The JavaScript storage verifier checked the proved execution state and all eight history words. Four exact timestamps matched slots 11918080, 11918048, 11918016 and 11917984. The second row bound the earlier root. The first and second check used the same two committee changes. The seven earlier changes plus these two give nine transitions, without double counting.
* The four previous public attempts remain refused. There were no late parent additions or relaxed clock or history checks. A preliminary header probe on a third service returned HTTP 404. That endpoint furnished no evidence. The first intake used the existing explicitly overlapping public example, with the previous three-service pin refusal unchanged.

The [two local reports](direct-example/measurements.json) preserve the original times. After expiry, reproduce the signed inputs with `node direct-follow.mjs historical`. Historical results have null check times. The Git selection and measurement files cannot prove a wall clock, ownership or real-time completion.

## What was verified after the deadline?

[The original evidence](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/60231f48e50de3c73c24413c00c5d734e08e856a) used JavaScript for the eight storage entries and Geth for execution headers. In the [later, offline repeat](direct-example/recheck.json), [Geth](../lineage.go) also verified the two storage proofs from the pinned files. The historical command reports no observation time. Running the expired example as current stopped.

For each path the [second storage reader](direct-history.mjs) starts at the finalized header already verified by both light clients. It recomputes the parent link and execution header, then checks the [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) account proof, including its code, storage root, nonce and balance. It verifies eight unique keys against the trie and decodes them independently of the JavaScript storage reader. Each expected timestamp uses the slot after the desired beacon root. A missing or overwritten timestamp stops both readers. The slot of a block cannot in general be inferred from the time of its child.

All four ordered timestamps and roots matched on each path. Input order can vary. A valid target alone is insufficient when a neighbor, account proof, height, committee change or parent is wrong. The two programs use the **same public data**. This adds a software check, with zero additional witnesses. It leaves the four previous refusals unchanged.

### Was there actually a block in each slot?

The parent of a block at slot S+1 can predate slot S if the latter was empty. A valid storage proof and matching timestamps alone cannot settle that question. The selected root already has its own finalized header. To check all four slots, a [separate public replay](direct-headers.mjs) reopens [eight header responses](direct-example/headers.json) collected **after expiry** from the same two service routes. The collector asked for every public root using `GET /eth/v1/beacon/headers/{root}`. This supplement has no current or private mode.

Each response must be canonical, finalized and non-optimistic. Check the SSZ root derived from the five header fields against the corresponding proved root, then compare the actual slot inside that header with the expected slot. Both routes matched all four. An invented missed-slot case fails even if both records agree on the earlier root. The verification trusts the signed execution state's commitment to the root. It makes no separate proposer-signature claim. The supplemental files do not backdate the observation or change any earlier decision.

## What if the earlier bootstrap file is lost?

[Recovering the older file](BOUNDARY-RESTORE.md) now works from two fresh public deliveries **if the reader retained the earlier authenticated receipt separately**. The recorded test omitted the original bootstrap and historical crossing files. It verified the last two transitions and both finalized points. Its starting receipt was this operator's earlier public example. The separate-custody requirement stays open.

## Reproducing the public check

Use the [complete checkout and dependency preparation](../REVIEW.md). This path uses Linux, Node 24.20.0 and Go 1.27.5, both pinned Go module caches and the installed `integration/local-console` lock. Disconnect external networking and leave only loopback before running anything below from this directory. No node, API key, live account or participant record is required.

```sh
export GOPROXY=off GOTOOLCHAIN=local GOWORK=off CGO_ENABLED=0
node ../review-check.mjs
node direct-example.mjs historical
node direct-follow.mjs historical
node direct-headers.mjs
node boundary-example.mjs
node --test --test-concurrency=1 direct-finality.test.mjs direct-history.test.mjs boundary-restore.test.mjs public-pair.test.mjs
```

The original four examples retain their outcomes. The earlier public result and later check have separate commands. Failure to load a dependency or a different error is inconclusive. Do not change the clock to replay a current check. The test suite uses a simulated clock only in explicitly labeled tests.

## Optional private check for an already prepared reader

The normal recovery steps, frozen code and schedules have not changed. This is an optional offline research check with no output files. Nobody has to send anyone any notes. Do not use public example data as a private trust source.

* The common public download machine can run `node /path/to/direct-download.mjs` in an empty disposable folder. Require exit 0 and the [matching report](BOUNDARY-RESTORE.md#what-counts-as-a-completed-download) before using the files. The two routes always start from the public finality update. The only further requests are the preceding period pair, the public head's bootstrap, its execution header by hash and its immediate beacon parent. There is no account selector, history proof request or retained root input. The service can still observe the machine's network address and timing. Someone seeking anonymity should obtain the same public data offline, independently of the custodian. No direct request from a holder is necessary.
* For a private comparison use a trusted offline system. After [the existing local preparation](COMMON-WINDOW.md#checking-two-separate-notes-offline), leave only `source.json`, `prior.json`, `reference.json`, `controls.json` and `policy.json` in the owner's private directory. Use the same separately retained earlier receipt, local source pin and minimal outside note. Both earlier observations must already exist before the public downloads. Source control and the earlier trust decision must be checked separately. Never send or publish paths, contact details, logs, station labels, commitments or times.
* From that directory pass already retained regular files through read-only descriptors. The example names below stand for local paths outside the working directory. Private inputs must be owner-only files. Keep them separate from the implementation and the public download machine.

```sh
node /trusted/checkout/release/sepolia/replay/corroborate/origin/direct-private.mjs \
  < "$EARLIER_RECEIPT" 3< "$LOCAL_SOURCE_PIN" 4< "$OUTSIDE_NOTE" \
  5< "$PUBLICNODE_EARLY" 6< "$LODESTAR_EARLY"
```

Require exit 0 **and** the single line `Earlier committee matches the observed checkpoint. Origin and custody remain unconfirmed.` Any other outcome, changed inputs, missing output or interrupted observation means stop. This program does not create a receipt, promote an anchor, renew trust, identify a person or activate a write path. A later check must use the exact same prior and reference. Even a successful comparison cannot tell who controlled a machine, prove a clock, or show that an earlier save finished. No user or record from the funded recovery exercise was involved.

### One private return using the same earlier observations

Optional software path only. The public data above cannot be used to authenticate a private source. The private test uses fictional control groups, simulated delivery times and a test clock.

A reader who already completed the earlier check can use the existing [reservation](common-private.mjs) in a separate private working copy containing only the same `policy.json`, `prior.json`, `reference.json` and `controls.json`. A complete reservation must predate both later downloads. Keep its `keep-apart.txt` separately. Losing it or regenerating it later invalidates the comparison. The pin binds those **four files**. It cannot prove when a file was saved or who held it. Keep the original source and early packets separately as well.

For a return, the five files used by the earlier command must be present unchanged alongside `receipt.json`, `publicnode.json` and `lodestar.json`. The two standard later packets must contain their immediate parents at collection. Public hold examples and historical supplements are refused. Supply the separately held reservation pin on descriptor 7. Inputs stay on a trusted, disconnected system.

```sh
node /trusted/checkout/release/sepolia/replay/corroborate/origin/direct-private.mjs --return \
  < "$EARLIER_RECEIPT" 3< "$LOCAL_SOURCE_PIN" 4< "$OUTSIDE_NOTE" \
  5< "$PUBLICNODE_EARLY" 6< "$LODESTAR_EARLY" 7< "$RESERVATION_PIN"
```

This reruns the earlier comparison from the retained root, applies the earlier of the two deadlines and checks all four later entries with both storage readers. Require exit 0 and the single line `Earlier checkpoint and later history agree. Origin and custody remain unconfirmed.` Any other result is inconclusive. The tool has no option to renew the clock or fall back to an earlier check. A historical reply, a copied pin and a locally matching file set cannot establish separate custody or prove a human witnessed an outage. No change to the independent recovery exercise follows from these tests.
