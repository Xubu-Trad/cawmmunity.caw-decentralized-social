# Handoff · 13 December 2026 · New York

**PREPARATION · Public deployment BLOCKED · Public acceptance 0/12 NOT_RUN · Independent review pending**

| Review input | Value |
| --- | --- |
| Branch | `research/portable-proof-sources` |
| Last code revision including the artwork correction | `f5e88e0a63fdd7b505637e47a6ca8d2f57235eff` |
| Collector, replay controls and question reader | `999ebeaf61b9e972c4c22ec1b27a4e36b1722b68` |
| [Checksums](SHA256SUMS) SHA-256 at last code revision | `588e81f3ab50ff0a7157475ef4376c064ba64de8d0a40706a4f246bc5a42a82f` |
| Frozen parent #75 | `36c19d535cf594f0f81e5f478c58396066f1a3af` |
| Parent recovery manifest SHA-256 | `0d8ab48c516cfd216b08a2265e09aaa7a0bdb102cae4bd947835b412f1922cf4` |

This handoff is a separate documentation commit. Changes are additive against #75. The local authoring checkout has an earlier Git base and unrelated work. Only the listed new files were assembled against the published parent. The annotated [interview comparison](INTERVIEW.md) explains the decision to automate checking and leave authority with people.

## Reproduction record

[Commands and input requirements](README.md) · [Site commands](../../../../sites/agency/README.md) · [Detailed source inventory](SHA256SUMS)

Linux, Node 24.20.0, Go 1.27.5 with the pinned Geth module, Anvil 1.5.1 and offline Chromium. The initial Windows source checkout lacked installed dependencies. The protocol tests ran in the prepared Linux tree with the same seven portable executable/test sources and the pinned parent replay sources. The checksum checks ran in the authoring tree. No fresh Solidity compilation is claimed.

**PASS_WITHIN_SCOPE · Public Sepolia beacon contract.** The block captures predate this change. The new code independently repeated finality verification relative to the example root, executed both archived blocks, rebuilt the two storage proofs per block using only witness data, then separately verified the portable copies. Checksums and offline playback passed again after extraction from a new local ZIP.

| Block | Receipts | Prior and new slot timestamps | Proof transcript SHA-256 |
| --- | ---: | --- | --- |
| 12,332,195 | 105 | 1797106272 → 1797204564 | `b18d3d75d1eb222e8a056ac76c1651b97ff1faa91a59b2d9bb35fdbf8ed1dafd` |
| 12,333,044 | 117 | 1797117024 → 1797215316 | `659c6370228ea87041b4f4f4f105db8eb65ed3db99ed9ccd7c2af035e32c76a7` |

**INCOMPLETE then PASS_WITHIN_SCOPE.** On 12,333,044 the PublicNode probe returned RPC error 4444. The live collector recorded its first attempt as incomplete. The separately selected ethPandaOps origin served both proofs. Its ordered bytes matched the offline reconstruction exactly. No data from the first source was required. The historical witness itself came from ethPandaOps, so this is not a second operator reproduction. A mixed witness and an empty state set each failed without proof output. The starting root was supplied for comparison. Its independent authentication is NOT_RUN.

**PASS_WITHIN_SCOPE · Local funded evidence.** A fresh Anvil continuity exercise used the four previously compiled rehearsal artifacts, disposable credentials and a simulated lost sponsor response. All ten actions were recovered. The transfer preserved 38,950 available and 50 staked. The portable tests used synthetic canonical tries built from the observed storage words using Geth. Strict reading of the original explicit-zero Anvil transfer correctly failed. This is component coverage. There is no public funded transaction. Seven new tests, 14 parent tests and the parent Go suite passed without skips. The two loopback services are a local fixture only.

**PASS_WITHIN_SCOPE · User review.** The new standalone reader opens from both copied site builds. Both reader files have SHA-256 `96c4ac94f584d19012fec93c81a52001789379cc8f313a6c088b3580aac7b6ab`. Chromium checked 14 decisions on both sites at 390 and 1440 pixels and at 320 and 820 on the developer site. The first script-disabled check missed the fallback label. An ordinary visible label fixed it and the 320-pixel script-disabled test passed. No additional requests were made by the reader. The preview kept 156 Lantern files byte-identical and changed the two copied entry pages to link the reader. The standalone design uses Moonlit Vale. The ten existing theme sets were preserved by hash, with no new all-theme motion or pixel claim. WebKit, Firefox, physical devices and live publication were NOT_RUN.

## Independent checks and open decisions

[ahdmesh’s review of #74](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/74#issuecomment-7686457096) independently reproduced the local work at `fc622e71db2159b3ecb211503c7b0335f1b84e61`. The report includes 24 block checks, 114 account proofs, 325 storage proofs and the ten actions at four browser widths. The reviewer recovered the post without another transaction and independently checked the 5,000 fee, 38,950 credit, 50 stake and 5,000 lifetime staking counter. The [WD-27 report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/74#issuecomment-7685918964) reproduced the Node and local-chain work on that revision. Browser tests were NOT_RUN there. These are separate reports. Neither approves this increment.

**74-R01-F01 · Correction.** Earlier reports used a local count of 209 paths. [The public comparison](../../../../sites/agency/README.md#artwork-count-correction--74-r01-f01) is 183. The registration root contained 26 additional PNG masters in the authoring checkout. Neither the #74 nor the #75 Git tree includes those files. The same comparison produced 183 paths and 67 distinct content hashes with and without those local originals. Altering a byte in a disposable copy failed the check. No artwork has been removed.

**73-WRP-R01-F02 · PARTIALLY_ADDRESSED / OPEN.** An independently authenticated starting checkpoint, a second operator's restoration, general historical availability and a procedure for a lost original digest are outstanding. Public RPC operators can observe account selection and timing. No automatic signing, resubmission or voting is provided. The user's record and digest stay outside the archive. Use the offline paths or your own node where possible.

**Manifesto.** F03 mint destination and F04 fee splits remain open with all 14 trial questions. A display comparing alternatives does not authorize settling either way. Rules, deployed sites and contracts are unchanged. [Review and release conditions](../../review/stages.md) still apply. Authority and economics, relay and wallet review, actual approved deployment, independent participation, availability and the builder-disappearance exercise remain unresolved.

**Next.** Have a separate operator reproduce the public controls with their independently authenticated root and archives. For funded calls, establish a portable source of the missing historical storage and getter data when a witness alone is insufficient. Keep the original-digest and unambiguous-transaction requirements pending a reviewed alternative. Never infer consent to sign from a reconstructed historical transaction.
