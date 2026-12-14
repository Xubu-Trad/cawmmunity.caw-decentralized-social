# Engineering result · 14 December 2026

**PREPARATION / BLOCKED** · public checks **0/12 NOT_RUN** · trial decisions **14/14 OPEN**

[Read the UI in both languages](REVIEW.md) · [Run it locally](README.md) · [Issue matrix and upstream comparison](AUDIT.md) · [Feedback and revision register](FEEDBACK.md) · [Account reconstruction](../../release/sepolia/replay/accounts/README.md) · [Separate Beacon observation](../../release/sepolia/replay/beacon/README.md)

## What is in the candidate

The research branch `research/japanese-access-and-sepolia-recovery` builds on the **unmerged** [#80 head](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/03a9e06546033454094a07ac1e69a18a2005aa94). It preserves every parent source and evidence inventory. Review by full commit. The final handoff is an additional record and does not alter those sources.

| Commit | Increment | Review |
| --- | --- | --- |
| [c267930cd0694069fa78a471b1922e6194384959](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/c267930cd0694069fa78a471b1922e6194384959) | Read-only checkpoint selection, ordered receipts and cross-implementation state reads | New external reproduction INCOMPLETE |
| [861ced74825c5f421dcb93014861d283e0104cee](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/861ced74825c5f421dcb93014861d283e0104cee) | Two-site Japanese candidate and wallet presentation overlay | Human reading INCOMPLETE |
| [2614ad9022222e293e8dd395f34d318612ce848e](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/2614ad9022222e293e8dd395f34d318612ce848e) | 21 Chromium captures, instructions, feedback and SHA-256 index | Requires direct Safari follow-up |
| [342d1191abf2479f9b8b4b2052a18e4074d3dcf3](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/342d1191abf2479f9b8b4b2052a18e4074d3dcf3) | Start directly from a Beacon source and replay the same historical accounts and receipts | Independent source ownership INCOMPLETE |

## What a visitor can do

Choose 日本語 before signing in. Read the Journal or select a board. The new first page describes what is hosted and who can see a post. The privacy page explains provider login, pseudonymity, public copies, access to a profile, the limits of deletion and what remains unknown about provider retention. The technical guide is a separate destination. Plain modes are optional.

The [language inventory](messages/review.json) binds 710 pairs and the behavior behind the warnings. Local examples can show a second reading beside the unaltered original. The live Journal never sends posts, images, decrypted DMs, signatures or wallet activity to a translation service. Current site identity still depends on the host and login provider. Export does not prove migration or control of an NFT.

The full source pages, protocol evidence and original excerpts stay in English with clear labels. No translation of external authentication dialogs or a real user's post was attempted. Production localization is explicitly blocked. The [invitation to review the Japanese screens](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/72#issuecomment-7712312612) asks for voluntary feedback without a CAW login. Get fluent and independent bilingual review before making any public claim about language quality.

## Tests in this cycle

All counts refer to the listed environment. Overlapping fixtures must not be added to estimate readiness. These are project-side tests, separate from prior independent reviews.

| Scope | Observation | Status |
| --- | --- | --- |
| Locale, safety wording and meaning | 35/35 with no skips. Missing keys, placeholder changes, altered conditions, unsafe fallback and stale source inventories are rejected. Human meaning still needs review. | PASS_WITHIN_SCOPE |
| Browser exercises | Six local scenarios per width at 320, 375, 820 and 1280 px in Chromium 145 and Playwright WebKit 26.0. WebKit results combine per-width runs. | PASS_WITHIN_SCOPE |
| Two-site navigation | Both origins intercepted locally, 375 and 1280 px, with browser storage on and off. Four scenarios per engine. No authentication or network publication. | PASS_WITHIN_SCOPE |
| Real Safari, VoiceOver, IME and actual account sign-in | No Apple hardware used. The signed-out report has no example sentence that could identify a particular translation cause. | NOT_RUN |
| Art and motion | 183 common paths, 67 unique digests. The reported 209 included 26 local masters. 116/116 deployed image paths matched. The catalog keeps all ten themes, Japanese scene descriptions, illustrated and plain views. | PASS_WITHIN_SCOPE |
| Wallet UI | Chromium and WebKit, 390 and 1440 px. Register, fund, stake, post, follow, like, reCAW, withdraw and transfer within the 12-action local exercise. An independent public test-address observation exercised the separate read-only screen. Reviewed requests, signatures and call bytes remained unchanged on language switching. | PASS_WITHIN_SCOPE |
| Funded rehearsal | The separate two-node exercise matched all 29 transactions. Former owner withdrawal and obsolete owner epoch were denied. The buyer's ending balance was 111,000 test units. Ending vault balance was zero. | PASS_WITHIN_SCOPE |
| State and receipt comparison | 80/80 account checks. 34/34 additional Beacon checks. The direct observation and recovered path agreed at slot 11,795,232 and block 12,337,963 after 337 committee transitions. Both historical replays matched 222 ordered receipts, including 7 reverts and 628 logs, plus 8 beacon storage values. | PASS_WITHIN_SCOPE |
| Local funded account reads | 352 comparisons over ten operations in partial local state. 120 account proofs, 331 storage keys, 95 code reads and 137 getter results. These are overlapping counts. | PASS_WITHIN_SCOPE |
| Trial and release regressions | 43 adapter tests, 151 browser, observer and review checks, and 8 decision checks completed. The formal readiness command correctly refused authorization. | PASS_WITHIN_SCOPE |
| Funded public CAW name and public onboarding | No approved contracts, funded CAW user or public sponsored social action verified. No live signature or transfer. | BLOCKED |

The [art report](evidence/images.json) records source paths, sizes and dimensions. The build extends the existing Immersion, Lantern, Agency and Focus layers. It keeps the flock, digital symbol, stone and smoke stages, Japanese skip and pause controls, a smaller motion budget on narrow displays, and a static reduced-motion path. A shared stage bounds the rendering work. Individual posts need no continuous animation. No illustration was redrawn. There is no claim about battery life.

In the wallet rehearsal the visible total could move from 45,000 to 50,000 tCAW when rewards arrived. Stale reviews were rejected in the tested client stages. This is **not** a contract-level fixed amount. In the separate continuity fixture, 38,950 tCAW including pending amounts plus 50 staked transferred with the name. The 5,000 lifetime counter was not added twice. Nothing in this exercise recovers a public funded CAW account.

## Negative and incomplete results retained

- An earlier run lacked temporary inputs, producing six failures and two skips. Restoring the exact inputs allowed the affected suites to run. A later regression run had 158 passes and one skip until the recorded-block directory was supplied. The browser, observer and release group was then repeated with the fixture, and the eight decision cases were checked separately.
- A first EELS read disagreed on the post-state. Loading the authenticated storage roots for accounts with only balance or nonce changes corrected the reconstruction. No equality requirement was removed. The older EELS guest's mismatched request roots remain recorded in the [parent](../../release/sepolia/replay/diverse/eels/README.md).
- The first proposed boundary lacked an exact child. A bridge attempt did not complete. In the additional Beacon-first run the attempt at slot 11,795,168 also stopped before a complete proof existed. A fresh comparison started from a later slot. We never treated a neighbor or partial result as success.
- Early browser runs timed out on the theme menu, language control, page load and reply. A test could find the feed composer before the conversation arrived. It now waits for the thread, verifies the exact parent ID, and checks that an unpublished feed draft stays separate. An incompatible URL matcher was also corrected. The cross-site runner now accepts the same WPE executable as the main runner. Additional narrow-screen runs timed out while a replay was in progress and storage was constrained. The cause was not isolated. All six scenarios at each affected width passed on separate reruns.
- Domain comparison is a point-in-time HTTPS read of the existing sites. Candidate switching between origins used a local intercept. The public sites have not acquired this UI through this review. Only the images from the approved source and controlled test fixtures are included.

## Release work that remains

1. `PUBLIC_DECISIONS_PENDING` — Preserve all [fourteen questions](../../release/sepolia/continuity/decisions/README.md). Start with the registration destination, like and reCAW split, and whether to bound value at execution. The current sink is not literal zero. The arithmetic, localized prompts and review comments cannot settle these questions.
2. `CANDIDATE_REVIEW_PENDING` — Freeze a candidate and seek independent review of its exact revision, rights, authority, wallet prompts and accounting. Earlier confirmations by ahdmesh and WD-27 are credited to their exact scope. Neither #80 nor this combined change inherits an approval.
3. `PUBLIC_CLIENT_AND_CHECKPOINT_PENDING` — Obtain a recent reference from outside the recovery package, document operator and archive provenance, and reproduce continuation from it. A separate origin and TLS key identify a transport. They do not establish distinct operators or prevent shared infrastructure.
4. `INDEPENDENT_REPLAY_PENDING` — Have a second operator collect raw data independently, compare receipt and account commitments, record omissions and reproduce the funded journey on approved public contracts. Separate historical controls from local partial state.
5. `PUBLIC_DEPLOYMENT_MISSING` — Keep wallet signing, sponsor and contract activation behind the existing release and separate owner authorization. Verify the chosen test token, runtime, test funding, two relays and all twelve public journeys before any readiness claim.

The next step is a clean reproduction from an independently chosen checkpoint and independently obtained archives, followed by the same transaction and account comparisons. In parallel, ask a fluent visitor which phrases are still confusing and a second reader to check all financial and privacy warnings. A new observation or a human endorsement does not authorize deployment.
