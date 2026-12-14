# Engineering handoff · 13 December 2026

**PREPARATION · Public acceptance 0 of 12 · Deployment BLOCKED**

| Record | Revision |
| --- | --- |
| Review branch | `research/independent-receipt-recovery` |
| Code and inventory to reproduce | `52421bcb02febed5d15d90303dd729806e0abe75` |
| SHA-256 of [manifest.json](manifest.json) | `18c6a4be731f9977265863a8b165bfa30129badec719dafd7e9bb84abda65453` |
| Parent on `research/deployment-bound-sepolia` | `8e00a687ed3d9e5116eaa01de0e3aec54cb39a55` |
| Last funded rehearsal independently reproduced in [#73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) | `bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa` · PASS_WITHIN_SCOPE |

This document follows the code in a documentation-only commit. The prior reports from ahdmesh and WD-27 cover the older rehearsal within their stated limits, including an optional browser check left unrun. No independent reproduction of this addition or approval for the parent wallet adapter was on record at preparation. Keep the packages and results separate.

The working directory included an older local Git base and unrelated changes. The review tree was built from the exact remote parent with 27 named additions. All 315 selected package, source and reference files matched the GitHub code tree by Git blob ID. No contract, prior manifest, original site source or artwork was replaced. Start from the remote revision. Use the pinned dependencies and [reproduction commands](README.md).

## Why this change matters

The prior recovery path asks the original sponsor for a hash. That cannot work if both the journal and the browser are gone. [The collector and reader](../browser/continuity/) can now establish successful inclusion using a saved authorization digest and a trusted later block, without a sponsor response. The fresh reader verifies the original signature, receipt, payer and account proofs even after ownership changes. It cannot restore a lost signing key. If the user lost the digest too, or the archive is unavailable, delivery remains unresolved.

## Evidence

* **PASS_WITHIN_SCOPE** · Linux, Node 24.20.0, Anvil 1.5.1. Ran `exercise.mjs` and `check.mjs` twice on fresh local chains with distinct anchors, using the four compiled fixture artifacts. Both runs recovered ten distinct actions and rejected all 21 incomplete or altered cases. The parent adapter regression command `node --test release/sepolia/browser/adapter/*.test.mjs` also passed all 43 tests. The delayed post was the second transaction in block 22. Its receipt showed the 5,000 tCAW debit before the transfer in block 23. The name carried 38,950 available and 50 staked, with 5,000 already credited in lifetime staking rewards. This sequence retains 50 staked, unlike the earlier wallet run. A separate process recovered the original hash. The sponsor nonce remained unchanged during lookup.
* **PASS_WITHIN_SCOPE** · The browser suite ran after stopping the EVM. Chromium 145 with Python Playwright 1.58 verified all ten actions at 320, 390, 820 and 1440 pixels, including touch emulation, a wrong anchor, incomplete file and reset during verification. No wallet calls or outbound data requests were observed. The ten-file export matched [archive.sha256](archive.sha256).
* **PASS_WITHIN_SCOPE** · [Accounting](decisions/) has eight passing Node tests, including the seven recorded account snapshots and a 64-recipient case. The three-person figures are predictions. Uneven-share tree replay is outside the model. The separate [privacy register](privacy/) pins 49 files and tracks 14 risks. The linked local site, media, messaging and succession tests passed (6 + 7). These checks do not review live operators or establish anonymity.
* **PASS_WITHIN_SCOPE** · [Both site previews](../../../sites/immersion/) add adjustable motion and typography, depth effects and an accessible Journal text dialog. All five original site suites and four-width checks passed. The ten presets kept all 209 recorded artwork paths byte-identical, with 80 framing comparisons and eight pixel comparisons within visible art regions. A serial run recorded about 17 ms between frames at the three smaller widths and 33 ms at 1440. Desktop performance needs another pass.

## Failures retained and open limits

The first fixture read a receipt before mining completed. It now waits for success with a bounded poll. Adding the unrelated transaction exposed two ineffective negative tests. The former wrong index became the true index, and removing a log from the first receipt did nothing. Tests now select a different index, remove a log from the actual post and require each mutation to change the input. The corrected suite rejected 21 incomplete or altered inputs.

The initial whole-page comparison detected a desktop documentation panel border below the illustration. The check records those differences and compares the illustration regions separately. The upload regression initially lacked a fixture in the temporary test tree. Restoring the original sample resolved it. Firefox, WebKit and physical devices were **NOT_RUN**.

**INCOMPLETE** · All 14 [trial decisions](decisions/README.md) remain open, including the zero-address deviation, pricing, payout splits, staking eligibility and rounding. Usernames, posts, funding and call timing remain linkable. A collector sees lookup activity. Recovery requires a saved digest and retained chain history. Treat raw proofs as sensitive. Encrypted DM recovery and durable media remain outside the limited trial.

**NOT_RUN** · No new public-network evidence, deployment, public signature, public website update, independent operator replacement or three-party acceptance. The local anchor is a fixture input. This reader does not establish consensus finality, replay execution or prove that an unmatched request was never delivered.

**Next** · Bind the collector to an independently verified finalized execution hash and the existing execution replay, preserving a distinct local-only path. Require matching results from a second operator's archive after the sender and sponsor are offline. Keep missing data unresolved. Before pilot deployment, resolve the scoped decisions, authority review, executable wallet and relayer review, independent reproduction and objections under the [release stages](../review/stages.md). Separate authorization is still required.
