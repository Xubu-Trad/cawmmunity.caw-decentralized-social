# Checking a recent starting point with no earlier CAW file

**Research only. No request for records or participation.** The [recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) and [frozen procedure](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116) are unchanged.

A newcomer has two different questions. Does this archive agree with something I can authenticate independently? And do its records fit together? The second check alone can accept a coherent old history. This experiment requires two separately obtained observations and can **reject** an archive. It cannot tell who controls its sources.

## Where trust must come from

1. Before consulting a proposed archive, privately authenticate a recent finalized Sepolia beacon root and its occupied epoch boundary S. A service suggesting its own root and committee is insufficient. For a participant, use a source with a separate, independently maintained trust history and a way to authenticate the other end already known to you.
2. Separately obtain the later finalized execution block number and block hash through a different, independently authenticated path. The collector never submits the earlier root, selection, name or account to that path. Require a fresh observation of finality, not a head, a pending block or an assertion supplied by the proposed archive. The independent observer must be able to challenge either reading without using the builder.
3. If custody, source history, clock quality, control boundaries or the private channel are unclear, **stop**. Never substitute URLs, public identities, contact lists, device details, timing disclosures, wallet signatures or a public challenge for those checks. No sign-up or public role announcement. There is no new CAW authority. No root is installed.

An established reader must retain its previous trust and continuity checks. Never use this path to override an existing pin, explain away a conflict or reset an expired receipt. A newcomer who lacks reliable outside authentication still has no trusted starting point. Ethereum's [weak subjectivity guidance](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) and [light-client initialization](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/#initialize_light_client_store) explain the external assumption.

## What the reader checks

- Only chain 11155111. Two epochs from S to T in the same sync committee period. Require an advance of 64 slots. No nearest-slot substitution, boundary rollover or in-place renewal. Across a rotation use a separately verified continuation from an earlier trusted committee or stop. The additional transition records carried by the transport do not establish a starting key.
- The local test assumes clocks accurate to 15 seconds. Require the readings in order, with disjoint uncertainty intervals, before either proof acquisition. Require the signed attestation to postdate the first reading and the signature to have occurred by observation. Stop at **S time plus 1,785 seconds**, even during verification. The pair of proof downloads must fit in 90 seconds and live verification must take less than 90 seconds. Wall and monotonic elapsed time must agree within rounding. This deliberately narrow test window is a local rule and gives no guarantee about a clock or possession time.
- Geth first derives four pairs of historical timestamps and roots using only the independently supplied execution number and hash, a header and the account and storage proofs. It derives lookup positions from that header, without seeing the claimed starting root, the signing committee or the earlier slot. Compare both routes and require the second row to match S.
- [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) commits a **parent** root at a child timestamp. A matching row alone cannot prove the parent occupied S. Recompute the selected header root, require that exact slot, then verify the committee branch and signed finality forward. Across both routes, require the same signed final state, execution parent linkage, committed block hash, number and verified history rows. Recheck the rows against that signed state with both readers. Reject missing, stale or conflicting material.
- Public samples and the offline comparison have separate input and output labels. Neither sets initial trust, independent custody, time authentication, release or signing. No balance, private message recovery, full chain execution, funded archive recovery or controller identity is established by these checks.

## Private boundary of the experimental command

This is an interface for review. No outside reading, archive transfer or live participant test is requested. Only the fictional tests belong in public reports.

On an isolated, trusted Linux machine with dependencies already present, the no-argument `first-use.mjs` command expects a private empty working directory and six owner-only regular files opened read-only by its caller. It uses no network client for the comparison. Check the environment, compiler, caches, shell and logging before doing anything sensitive. A disconnected process does not guarantee anonymity on a compromised or monitored machine. Run only the public tests if uncertain.

| Descriptor | Local input |
| --- | --- |
| 0 | Earlier finalized beacon observation with schema `caw/sepolia/outside-recent/1`, chain, observedAt, slot and root |
| 3 | Separate finalized execution observation with schema `caw/sepolia/outside-execution/1`, chain, observedAt, height and hash |
| 4 | Local `caw/sepolia/local-control/1` inventory with chain and nonempty earlier, fresh and excluded groups |
| 5 | Starting light client bootstrap |
| 6, 7 | Ordinary linked packets, publicnode then lodestar, for offline verification only |

Use random nonzero 32-byte local labels in lower-case hex without a prefix. Assign one per shared controller, including upstream dependencies, and use that same label everywhere it applies. Exclude the builder, archives, proof providers, overlapping infrastructure and any other disqualifying control. No labels derived from people, domains or wallet addresses. A repeated label refuses the check. Omitting or falsely separating a controller can fool a checklist. If the inventory cannot be confirmed privately, stop.

The fixture in `first-use.test.mjs` shows the six inputs using public records and a simulated clock confined to a test child. The real command takes no clock, external path, URL or target argument. It rereads the files and checks the deadline again after both clients finish. Use the process exit status with the final message. A missing or interrupted result is incomplete, even if the files still match. A successful comparison only means the supplied records agree under the stated assumptions. It writes no accepted checkpoint or completion token.
