# Did a public Sepolia comparison establish a trusted start?

**Priority 1 · Independent funded recovery is on hold / not yet independently witnessed.** No collection, enrollment, booking, delivery, restart or cutoff is scheduled. The [coordination notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) and frozen reader are unchanged. No addresses, names, files, endpoint details or replies are requested.

**No.** One operator checked public Sepolia data on 2 January 2027 UTC. Both retained roots, code and captures are distributed together. Two services can share a backend. Neither a valid signature relative to an earlier committee nor agreement between services establishes independent custody, correct clock time or the origin of the earlier roots. Never import these roots into a trust store. All 14 trial decisions remain open. There is no public CAW deployment, signing or payment here.

## If you just arrived

* **Reading about recovery?** Start with the [fictional example](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/05a6e4114f2a8b6fdf185510de2722a2534ecab0/release/sepolia/replay/block-range/logbook/return-lab/ONE-NAME.md). Only that example is needed. It cannot witness the exercise.
* **New to a proposed archive?** Require a recent finalized checkpoint from a source you have authenticated separately before inspecting that history. A checkpoint is a particular epoch and block root. An epoch here is a 32-slot interval. The [outside-tip review path](../RETAINED-START.md#optional-check-against-a-later-observation) can also insist that the candidate reaches the *later* checkpoint you observed. The tool cannot authenticate the people or sources for you.
* **Already have a prior record?** Preserve it separately and [check continuity](../HELD-ORIGIN.md). Keep the first conflict, interruption, missing entry or expiry. Do not switch to a new start after a failure. A chain can be internally consistent and still be old.
* **No safe way to confirm separate control?** Stop. A public post, second provider, self-written receipt or hash in this folder cannot fill that gap. Keep names, contacts, timing, ports, routes, local records and control labels private.

## Reproduce without contacting a service

Use the [locked review setup](../../REVIEW.md#reproduce) with Linux, Node.js 24.20.0, Go 1.27.5 and the existing dependencies. From `release/sepolia/replay/corroborate` in an isolated disposable environment with only loopback available, run the following. No real account, node, secret, public request or participant file is needed.

```sh
node review-check.mjs
node --test --test-concurrency=1 origin/retained-start.test.mjs origin/alignment.test.mjs
node origin/alignment/public.mjs
```

Expect 16 tests across the two files. The last command prints one historical comparison, including **two incomplete results**. Exit zero means the comparison ran. Missing output, an error or an unexpected result is incomplete. Never use the exit code as a checkpoint, outage signal or release vote.

### What each program checked

1. [Reopen both stored headers](../period-1455/earlier.mjs) at slots 11918368 and 11918816, keeping the original incomplete result. Recheck the recorded outgoing committee against both bootstraps. The old key proof can predate these stored blocks inside the same period. It cannot become a later tip.
2. The JavaScript reader derives the header root, checks the finality flags and binds the epoch **and** root. In [Gloas](https://github.com/ethereum/consensus-specs/blob/master/specs/gloas/light-client/sync-protocol.md) the finalized root has generalized index 735. Its first sibling is the SSZ little-endian epoch in the [checkpoint container](https://github.com/ethereum/consensus-specs/blob/master/specs/phase0/beacon-chain.md#checkpoint). The [epoch comparison](epoch.mjs) proves nothing on its own. The full branch and committee signature must then verify.
3. Follow committee periods 1454 → 1455 → 1456. Validate both transitions, membership and finality. Geth starts separately from each saved root and the raw proofs. It receives no derived committee or proposed answer. It checks the signed beacon chain. The public one-slot example additionally checks the execution header with Geth. These are two implementations used by one operator.
4. Keep age and history checks separate. The local policy requires an occupied epoch boundary, a capture window no longer than 90 seconds and an age strictly below 1,800 seconds including 15 seconds of clock uncertainty. The signature slot must have started at least 15 seconds before its observed response. These conservative review limits are project policy. They do not define Ethereum validity or prove local clock accuracy. A skipped boundary or short margin is inconclusive. Public services can briefly be at different stages of finalization. Preserve mismatches without diagnosing a fork from that alone.

### Read the two results

**B · INCOMPLETE_PARENT_LINK.** At epoch 372750 both routes proved the same finalized root at slot 11928000 relative to the retained data. The second transition had 441 participants, then 448 per route at signature slots 11928087 and 11928066. The execution block 12460071 belongs to slot 11927997. The gap is three. The private reader requires the actual parent link for either of its supported gaps (one or two). The simple public comparison only checks a direct one-slot parent with Geth. Nothing widens those limits.

**H · INCOMPLETE_CLOCK.** At epoch 372754 the matching header was at slot 11928128. The first signature was 11 seconds old. The pair must fail. For diagnosis only, the second signature (24 seconds old, slot 11928193, 448 participants) verified through both older roots and both implementations, with matching execution block 12460185 at the adjacent slot. This single result cannot substitute for the refusal. The [earlier two-second case](clock-edge.json) is also a regression test. No timestamps were shifted to get a pass.

### All fixed-route observations

The timestamps below are local Unix seconds for public data, never records from a participant. The age column gives seconds since the two signature slots began, in the order PublicNode and Lodestar. A gap is the header slot minus the projected execution block slot. All eight pairs had matching reported header roots and execution hashes. Only the stated proofs were checked. No earlier refusal was replaced.

| Sample | Local seconds | Epoch | Beacon slot | Gap | Ages | Stop |
| --- | --- | --- | --- | --- | --- | --- |
| A | 1798870585–1798870586 | 372750 | 11928000 | 3 | 13 / 194 | Clock margin missed |
| B | 1798870667–1798870668 | 372750 | 11928000 | 3 | 23 / 276 | Parent link incomplete |
| C | 1798870879–1798870881 | 372751 | 11928030 | 1 | 8 / 116 | Boundary skipped and clock margin missed |
| D | 1798871173–1798871175 | 372752 | 11928063 | 1 | 2 / 26 | Boundary skipped and clock margin missed |
| E | 1798871566–1798871568 | 372753 | 11928096 | 1 | 10 / 23 | Clock margin missed |
| F | 1798871635–1798871637 | 372753 | 11928096 | 1 | 7 / 92 | Clock margin missed |
| G | 1798871821–1798871822 | 372753 | 11928096 | 1 | 2 / 278 | Clock margin missed |
| H | 1798871939–1798871941 | 372754 | 11928128 | 1 | 11 / 24 | Clock margin missed |

The [sample digests](observations.json) cover the exact JSON from the [fixed public collector](capture.mjs). Only B, G and H are bundled in full as distinct replay cases. Only observation notes remain here for the other rows. The collector used the PublicNode and ChainSafe Lodestar beacon services, with PublicNode and Tenderly for finalized execution headers. It requested head status, the finalized header, finality update and prior committee proof, then chain ID and finalized execution block. It discards transaction lists. Earlier path discovery found different availability, including missing header routes and a light-client update one epoch behind a head response. Those preliminary probes were outside this fixed series and cannot authenticate a source.

The optional collector is time-limited to period 1456. Public services see network metadata. Do not run it with private observations or delegate the choice of a root to it. The offline command reads only fixed samples. Review [Ethereum weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) for why a recent outside starting point still matters.

### Retained failures

The first terminal comparison reused the earlier reader's 64-slot advance and failed two tests. The explicit terminal mode now checks that later slot directly. The old behavior remains mandatory for the initial observation. The first draft of the diagnostic loaded an unavailable transitive dependency, before a complete sample was saved. It now uses fixed public transport and header checks with the existing offline dependencies. No failure count or local success establishes independent custody.
