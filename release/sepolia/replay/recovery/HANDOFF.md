# Handoff · 13 December 2026 · New York

**PREPARATION · Independent review pending · Public deployment BLOCKED · Public acceptance 0/12 NOT_RUN**

| Review target | Revision or SHA-256 |
| --- | --- |
| Branch | `research/finalized-receipt-recovery` |
| Latest code, including the transfer review | `e13aa1cc4054c4b34e956c2773bbdb68f7fea7fb` |
| [Transfer checksums](../../browser/transfer/SHA256SUMS) | `9228c85f58d09588d76c5fea49d7cbbe3367f1fde46de4276340cb7e6c0d9e91` |
| Recovery and Journal code | `8aa6e76f281e4d3ebb79f7a6d285aef874095234` |
| [Recovery manifest](manifest.json) | `0d8ab48c516cfd216b08a2265e09aaa7a0bdb102cae4bd947835b412f1922cf4` |
| Parent, [PR #74](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/74) | `fc622e71db2159b3ecb211503c7b0335f1b84e61` |

This final handoff is a separate documentation commit. The local authoring checkout has a different Git base and unrelated changes. Only named additions were assembled on the exact GitHub parent. Existing contracts, manifests, website originals and public services remain unchanged.

## Review responses

* [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/74#issuecomment-7685918964) reproduced the Node, export and local-chain steps at `fc622e71`, including the lost post at index 1. PASS_WITHIN_SCOPE. Browser work was NOT_RUN. This was not a separate design review, independent balance calculation or clean run of the wallet parent alone.
* [ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7685986987) independently reproduced the wallet package at `8e00a687ed3d9e5116eaa01de0e3aec54cb39a55`, including desktop and touch, gas and fee accounting, receipt roots, account proofs and transfer of unsettled rewards. The review was qualified, with integration on hold. The earlier funded rehearsal at `bcc12d85` remains separate.
* F01 prompted the [quantified review](../../browser/transfer/). F02 prompted further work on independent recovery. Neither improvement has independent approval. F03 and F04 remain OPEN alongside the other [trial decisions](../../continuity/decisions/). Sending a mint payment to the trial sink differs from literal zero-address wording. The recipients and splits for likes and reCAWs are proposed interpretations. No protocol rule changed.

## What ran

Use the exact commands in [recovery](README.md), [transfer review](../../browser/transfer/README.md) and [Journal](../../../../sites/lantern/README.md). Linux, Node 24.20.0, Go 1.27.5, pinned Geth 1.17.11, Anvil 1.5.1, Python Playwright 1.58 and Chromium 145 were used. The local transfer run reused the four compiled fixture artifacts. No new contract build is claimed.

1. **PASS_WITHIN_SCOPE** · After a provider HTTP 429, the observer reopened its saved checkpoint and advanced through two committee changes. The live capture verified a signed finality update relative to the supplied root and replayed block 12,333,044. All 117 receipts and the transaction, receipt and state roots matched. Two ordinary public calls were found by signing hash and sender using both the original and reacquired captures. One succeeded and one reverted. The [record](sepolia.json) includes selection controls, header evidence and original transport digests. Two different witness sets reconstructed the same state. These are separate acquisitions from the same services.
2. **PASS_WITHIN_SCOPE** · All 14 recovery tests, eight parent replay tests and the Go replay suite passed. The first run failed at indices 2 and 82 in block 12,332,195. Geth encoded the empty logs as null. The reader now accepts that representation only from the locally replayed receipt and rejects an absent field. Tests cover an unrelated altered receipt, missing data, incomplete copies that cannot be combined, wrong root, sender or intent, and selection across four transaction types. A failed receipt never grants funded account status.
3. **PASS_WITHIN_SCOPE** · The funded binding used ten disposable signed calls with synthetic canonical tries. Strict verification rejected an unmodified Anvil explicit-zero storage proof. This is component evidence only. No public CAW-funded call was available.
4. **PASS_WITHIN_SCOPE** · Three arithmetic tests and both extended browser flows passed. A peer publication changed 45,000 to 50,000 tCAW during transfer review. The desktop flow stopped before signing, touch before sponsor submission. Rechecking showed 49,900 available including 5,000 unsettled, plus 100 staked. After further actions the actual transfer preserved 39,000 available and 5,000 already accounted for in lifetime rewards. Reload, receipt recheck and former-owner denial passed. The amount is a client snapshot, not a signed or contract-enforced limit.
5. **PASS_WITHIN_SCOPE** · [Journal](../../../../sites/lantern/) adds a keyboard and touch thread view for sample conversations and loaded replies. Both sites use smaller edge lights. Early hosted and framing tests timed out under load. Serial retries passed with the same inputs. The two-user local Journal, post and reply, original website suites, 158 preview checksums, 209 unchanged artwork records, 80 framing checks and eight artwork pixel regions passed. A quieter paired desktop run showed median frame intervals around 33 ms before and 17 ms after. Results varied with machine load. A text avatar can precede a hosted handle with its initial. Firefox, WebKit and physical devices were NOT_RUN.

## Remaining work

**INCOMPLETE** · The offline reader needs the original selector and historical archives. RPC providers can observe block queries. Separate operators have not yet reproduced this path. The public controls were reconstructed from mined transactions. They establish neither user consent nor a live funded CAW application. The local Anvil exception is excluded from public proof checks. This client still refuses ambiguous multi-action blocks. Full history, encrypted DMs and permanent media are outside this trial.

Next, implement a replaceable, read-only producer for the exact funded storage requests and test a clean handoff across separately operated archives. Require independently authenticated checkpoints and a reviewed deployment record. Keep every unresolved [release gate](../../review/stages.md) in place, including authority and economic review, wallet and relay review, public execution evidence, independent participant acceptance and separate authorization before any deployment.
