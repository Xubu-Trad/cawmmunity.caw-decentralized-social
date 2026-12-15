# Community.CAW · Funded Sepolia review

**PREPARATION · deployment BLOCKED · 0 of 12 public exercises run**

What changes hands when someone transfers a name? Can the next holder verify it if the original site is gone? Those are different questions. This branch puts the financial examples, client, execution readers, recorded public inputs and build instructions under one source revision so a reviewer can try both.

**[Start with the findings](REPORT.md) · [Run the checks](RUN.md) · [Review the trial rules](RULES.md) · [Inspect the source record](manifest.json)**

There is no public CAW pilot here. The public transaction below funded an ordinary deployment address with Sepolia ETH. Every CAW action in this package ran locally. No approval, signature, purchase, public relay or wallet connection is requested.

## Three checks worth repeating

1. **A change of hands.** Start at [the six withdrawals](RULES.md#how-much-did-the-next-owner-actually-receive). One operator's signed transfer is identical across six local histories. The recipient actually takes out 76,000, 80,000 or 85,000 test tokens. The contract moves the account as it stands at execution. Even the 80,000 cases differ. Decide which amounts two people must agree on before relying on a sale. The separate [three-name rehearsal](results/three1.json) follows a longer sequence through new earnings and a final withdrawal.
2. **A real receipt.** In [block 12,339,359](https://sepolia.etherscan.io/block/12339359) the [faucet transfer](https://sepolia.etherscan.io/tx/0x6b6327b497c1f7ed79c8d2ca9193a97f287d7531414ff5905f94e54d5be82a2c) created a 2.5 Sepolia ETH balance. [One command](RUN.md#4-repeat-the-sepolia-funding-measurement-without-a-wallet) repeats the historical calculation without a payer account proof in the execution input. Compare [162 ordered receipts](results/execution.json) and the post-state. Then verify [two later account responses](results/recheck.json) separately. The [pending view](results/pending.json) has no consensus guarantee.
3. **A fresh browser.** Use the [local Ledger](RUN.md#6-build-the-reading-sites-and-ledger) with disposable identities. Check a lost submission response, change the relay, then try the recipient from a new profile. Compare available credit, stake, earnings and personal wallet holdings. An old owner should be refused. The public Ledger preview reads Sepolia ETH with a selected provider and supports a separate anchored proof. It cannot submit a transaction. A hosted Journal login confers no chain rights.

| Question | Evidence to inspect | What remains open |
| --- | --- | --- |
| Can the core fit the current budget? | [Measured local costs, reserves and roles](OPERATIONS.md) | Actual limits at inclusion, separate participants and independent sponsors |
| What can a contract or service do? | [Authority inventory](rights.mjs), [constructor record](../review/contracts.json), [operational review](OPERATIONS.md#who-can-change-what) | Independent review of the exact source, deployed code and custody |
| Can someone else rebuild the account? | [Replay](repeat.mjs), [two providers at one root](restore.mjs), [recovery checks](../browser/pilot/check.py) | Independently chosen recent root, archive custody, public CAW execution and an unrelated operator |
| Do the texts support the economics? | [14 open items and alternatives](RULES.md) | Publicly documented decisions or explicit, reviewed pilot limits |
| Can visitors read, leave and return? | [Reviewer notes and Japanese reading instructions](READING.md), [browser results](results/qa.json) | Human translation review, Apple hardware, assistive technology and publication |
| Would a copy outlive the original host? | [Four-file archive and preservation plan](HOSTING.md), [artifact hashes](results/artifacts.json) | Independent storage, a working public client and recovery without builder services |

## What the public evidence covers

The [fixed history](snapshots/input-sha256.txt) is extended through period 1440. Each recorded onboarding check follows 338 committee changes. A historical root and separately identified sources are starting assumptions. The lowest observed participation count in this run was 365. A valid link to a descendant cannot tell a new reader which root to trust. See Ethereum's [weak subjectivity explanation](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/).

- The first three [records](results/offline.json) anchor the funding block through the [history contract](https://eips.ethereum.org/EIPS/eip-2935). These samples share before and after paths. Fresh final-state reads and fresh checkpoints do not make those paths independent.
- The [execution run](results/execution.json) instead starts from an archive batch, header and history evidence. Check Geth and EELS receipt bytes, the recomputed ordered trie roots and all three clients' reported scope. Ethrex has a different role in this comparison. Never count it as a third producer of all receipt bytes. Distinct client implementations running on the same machine do not supply independent operators.
- The fourth and fifth historical snapshots at [12,339,930](results/preflight.json) and [12,340,203](results/recheck.json) check the public payer and three conditional CREATE destinations. [Reproduction](RUN.md) uses captured historical clocks. Freshness, pending operations and deployment consent expire or change independently.
- Earlier attempts included an unavailable older account path, a timeout and incomplete checkpoint observations. A new directory and a later valid chain of evidence were used for each retry. Failed attempts are excluded from any agreement claim. [Run history](results/qa.json) distinguishes setup and product failures.

## Source line and review boundary

The review starts from [the earlier funded reference](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/8e00a687ed3d9e5116eaa01de0e3aec54cb39a55). It retains these successive heads as ancestors. The combined changes can be compared from that reference or by inspecting only the increment after #81. The source tree is the unit of review. The following commit adds only the manifest and report. No earlier branch was merged or rewritten for this exercise.

| Prior PR | Exact head | Included work |
| --- | --- | --- |
| [#74](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/74) | [fc622e71db](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/fc622e71db2159b3ecb211503c7b0335f1b84e61) | Recovery after sponsor loss and keyboard access |
| [#75](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/75) | [36c19d535c](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/36c19d535cf594f0f81e5f478c58396066f1a3af) | Locating finalized receipts and previewing a handoff |
| [#76](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/76) | [3e70d42935](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/3e70d429358bd60572ce41a586273a032d80b00a) | Rebuilding portable proofs and documenting unresolved rules |
| [#77](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/77) | [a4185091a6](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/a4185091a69835d45fa22fd3cb1d2aba7c795d45) | Checkpoint ancestry and archived execution |
| [#78](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/78) | [bf0ef2392d](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/bf0ef2392d4136752044c40bc9b0da0540f7a84f) | Onboarding and reconstructing account proofs |
| [#79](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/79) | [38ebf27889](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/38ebf278897b7a396b3dd07ccde1a657ea060df2) | Execution comparisons across three clients |
| [#80](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/80) | [03a9e06546](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/03a9e06546033454094a07ac1e69a18a2005aa94) | Geth and EELS receipt bytes with a separate source path |
| [#81](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/81) | [8db517ff48](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/8db517ff48884b2aa2edaf11fadd989aa448c2f5) | Japanese reading access and Beacon checkpoint recovery |

These are research inputs with differing scopes of reproduction. [ahdmesh's receipt observation](READING.md#responses-since-the-previous-register) concerns two earlier historical blocks. Prior local account reproductions do not approve the combined package. The revised receipt comparator, funded evidence, economic comparisons and browser changes all need fresh review. The old deployed-code, independent execution, wallet and stage criteria remain in force.

Use the [existing stage evaluator](../review/stage-gate.mjs) and [numbered acceptance checklist](../review/acceptance.md). No trial interpretation has been accepted by this review. Reviewers can reproduce any single item, identify a mismatch or decline to sign off. Share the revision, tool versions, inputs, observed result and limits. Do not post secrets, raw personal logs, signing requests or wallet recovery information.
