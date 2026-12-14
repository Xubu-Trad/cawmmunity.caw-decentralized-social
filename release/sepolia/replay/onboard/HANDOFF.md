# Sepolia checkpoint onboarding and archive recovery · 14 December 2026

**PREPARATION · public acceptance 0/12 NOT_RUN · cumulative integration HOLD**

[Repeat the checks](README.md) · [Previous handoff](../independent/HANDOFF.md) · [Release stages](../../review/stages.md) · [Artwork checks](../../../../sites/focus/README.md)

| Review item | Exact revision |
| --- | --- |
| Repository | Xubu-Trad/cawmmunity.caw-decentralized-social |
| Review branch | `research/checkpoint-onboarding` |
| Executable revision | `ec3ffdc505f9ee63bdafd55a1ea57c4327c1197b` |
| Parent #77 | `a4185091a69835d45fa22fd3cb1d2aba7c795d45` |
| [27 inputs](SHA256SUMS) · SHA-256 of inventory | `976f288b79d27d777060cd7495e9565a3c9209796b40d7bfe282606ab1c9f4fc` |
| Parent inventory · SHA-256 | `18262246ff5c91a9649fb488720063a55f6342f8988da1472a24cd919dc4e773` |
| Frozen recovery manifest · SHA-256 | `0d8ab48c516cfd216b08a2265e09aaa7a0bdb102cae4bd947835b412f1922cf4` |
| Optional historical inputs ZIP · 14,008,413 bytes | `c599b4dfb8b3fa569a221d26d794bf32f90fa5c8499ad716cf5c30bcc9d7f24f` |

The handoff follows the executable revision in a documentation-only commit. The ZIP is a local review copy. The [instructions](README.md) also work from public source data. No change to contracts, fees, wallet signing, relay privileges, production sites or main. The attached roadmap started at 8e00a687. #77 includes the later verification and archive work. This branch adds a separately reviewable reader and website preview.

## What we checked

**PASS_WITHIN_SCOPE · live Sepolia data, historical verification.** On 14 December a fresh finality update and a new bootstrap led to finalized beacon slot 11,792,544 and execution parent 12,335,338. See [finality](finality.json), [history proofs](link.json), [committee output](continuity.json), [input checksums](periods.sha256) and [corroboration](corroboration.json). The consensus verifier consumes the signed update. Other fields in the capture are acquisition context. The authenticated bootstrap supplies the execution branch.

- Lodestar supplied a bootstrap for the Geth v1.17.11 embedded Sepolia root at slot 9,032,384 and 337 successive committee updates. The Go verifier checked the committee branches, signing domains, participation and finality branches. Minimum participation was 365 of 512, final participation 495. The first same-period update establishes successor keys only. A fresh acquisition and offline replay agreed. This is a bounded historical cross-check. The old anchor cannot settle current weak subjectivity.
- The reverse proof followed 12,335,338 → 12,327,147 → 12,318,956 → 12,315,964. The parent beacon commitment yielded the same earlier root at slot 11,771,904 as #77. Both target hashes matched the forward light-client proof. PublicNode reported the new header finalized, canonical and non-optimistic. Tenderly and dRPC agreed on heights 12,335,338 through 12,335,340. The first corroboration attempt was INCOMPLETE. A retry succeeded. Agreement does not establish organizational independence.
- The caller may pin a root from a synced node or authenticate a statement using a separately obtained Ed25519 public key. The one-hour enrollment window, strict signature checks and immutable link fingerprint were exercised with disposable test keys, a simulated clock and recorded Sepolia data. The current captured root was also entered as a node-mode rehearsal. No owner-operated node or independently authenticated publisher was supplied. Real onboarding provenance remains **INCOMPLETE**.
- Raw binary 0x1501 inputs from eth-act restored the same block, receipt, witness and finality files byte for byte as #77. No original RPC answers were needed. Both blocks passed independent trie checks and Geth execution. Replacement attempts for both blocks survived a missing source and a wrong-height source in separate tests. The new importer accepts caller-pinned inputs without a built-in fixture list. Other heights and schemas remain untested.

| Block | Succeeded | Reverted | Regenerated beacon read transcript SHA-256 |
| --- | ---: | ---: | --- |
| 12,332,195 | 101 | 4 | `b18d3d75d1eb222e8a056ac76c1651b97ff1faa91a59b2d9bb35fdbf8ed1dafd` |
| 12,333,044 | 114 | 3 | `659c6370228ea87041b4f4f4f105db8eb65ed3db99ed9ccd7c2af035e32c76a7` |

**PASS_WITHIN_SCOPE · funded local controls.** Ten previously signed disposable Anvil actions covered registration, deposit, stake, follow, like, reCAW, unstake, withdrawal, publication and transfer. The verifier reconstructed and checked 352 ordered proof, code and getter rows twice. The transferred name retained 38,950 available including pending rewards and 50 staked. Lifetime staking earnings of 5,000 remained a separate counter. The owner changed and the epoch advanced from 1 to 2. Signed bytes selected transfer at index 0 and publication at index 1. Duplicate and unrelated intents failed. Both unrelated real Sepolia blocks rejected the local transfer.

The local control uses canonical partial tries from captured words, short-string preimages and code, together with the original signed actions and receipts. It neither authenticates original Anvil state roots nor replays an entire funded public block. The public reader requires a verified link, original intent, independent deployment pins, complete execution and receipt evidence and two agreeing evaluations. The fixture mode is isolated from that command. A positive public funded result remains **BLOCKED**.

## Verification record

- `node release/sepolia/replay/recovery/package.mjs` and both SHA-256 inventories matched in the full checkout. A partial test copy lacked the parent continuity manifest. The full checkout was used for that check. The source inventory does not rebuild the compiler or wallet.
- `go mod verify`, `go vet -mod=readonly main.go` in chain and the witness Go tests and vet in the parent Geth module passed. Coverage includes partial state, both public blocks and explicit missing-code supplementation.
- `node --test --test-concurrency=1 release/sepolia/replay/independent/*.test.mjs` passed 17/17 after supplying the four optional archive inputs and raw batches.
- `node --test --test-concurrency=1 release/sepolia/replay/onboard/*.test.mjs` passed 10/10 with no skips, using the independent archives, fresh committee captures, raw inputs and local action records. The first signature-negative assertion expected a child exit but the rejected first signature closed the input pipe early. The regression now corrupts the final signature and requires the explicit committee rejection after consuming all bytes.
- The [focus overlay](../../../../sites/focus/) adds position, previous and next navigation, hosted-profile attribution and a themed backdrop to the nonfinancial Journal. Chromium passed at 320, 390, 820 and 1440 CSS pixels, including keyboard, touch emulation, reduced motion, forced colors and reopening. The copied preview retained all 183 protected artwork paths, 80 framing measurements and eight sampled image regions. No artwork was regenerated. No deployment, physical devices, Firefox, WebKit or full assistive technology review. Those checks remain **NOT_RUN**.

## Open decisions, privacy and next review

The manifesto goal advanced here is carrying the funded account with its name and verifying it without depending on the original host. [The rules](../../review/) still require human decisions. ahdmesh's reviews of [#75](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/75), [#76](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/76) and [#77](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/77) apply to their reviewed revisions. F01 was fixed within its tested scope. F02 remains partly addressed and open. F03 and F04 remain open. All 14 trial decisions remain open. No independent approval transfers to this revision.

A malicious archive cannot choose a new trust root through the reader or supply precomputed getter answers. It can withhold data. A dishonest publisher, compromised local clock or replaced external fingerprint can still mislead an operator. Retain independent copies. Querying hosts exposes IP and block interests. Account activity is publicly linkable. Local lookup data and summaries require private storage. No protection against a compromised host, guaranteed erasure, restored private keys, recovered DMs or OS-level network isolation is claimed. Both execution paths still depend on Geth. No independent second EVM, long-term retention, continuous partial-state execution, full fresh wallet/relay rehearsal or public approval was established.

**BLOCKED** — CANDIDATE_REVIEW_PENDING, PUBLIC_CLIENT_AND_CHECKPOINT_PENDING, INDEPENDENT_REPLAY_PENDING, PUBLIC_DECISIONS_PENDING and PUBLIC_DEPLOYMENT_MISSING. No public signer or contract was activated. Next, obtain an independently operated recent checkpoint with provenance and a second operator's cold replay. Compare against a different execution implementation. After the required decisions, reviews and deployment authorization, repeat the funded account transfer against a genuine test deployment from another operator's archive. Require both owner epochs, balances, earnings and withdrawal evidence before considering public acceptance.
