# Trial decisions v1.1 · 13 December 2026

**PREPARATION · 14 open · 0 accepted · Public exercise NOT_RUN**

This companion to [rules v1](../../review/rules-v1.md) leaves the proposal at [8e00a687](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/8e00a687ed3d9e5116eaa01de0e3aec54cb39a55) unchanged. Read the [manifesto](../../../../sources/primary/manifesto-pinned.md) and [R2](../../../../sources/primary/r2-message.txt) through the [requirements index](../../../../sources/MANIFESTO_REQUIREMENTS.tsv). The [conflict register](../../../../sources/SPEC_CONFLICTS.md) records disputed readings. Amounts below are exact whole **test** tokens. Multiply by **1,000,000,000,000,000,000** for raw integer units. Network gas is separate.

## What remains to decide

The third column records what the trial selects or excludes. The fourth gives the alternative or evidence still needed. An alternative unused here has not been rejected by the community. OPEN applies separately to trial use and permanent adoption. Any future accepted entry needs a new version linking exact wording, revision, evidence, objections and the agreed decision process. See [review stages](../../review/stages.md). This file grants no approval.

| ID | Source reading | Provisional implementation | Alternative or missing evidence | Status |
|---|---|---|---|---|
| 01 | M-008 sends mint cost to zero | **Deviation.** Transfer to `0xdEAD000000000000000042069420694206942069`. Payer loses and destination gains the same amount. Supply delta 0. | [Original-token evidence](../../../../docs/C001_REGISTRATION_DECISION_PACKET.md) concerns a separate asset. Prove literal compatibility or resolve the deviation. No demonstrated key inaccessibility or supply reduction. | OPEN |
| 02 | M-009, M-034–041 propose cheaper long names | Lengths 1 through 8+ cost 1,000,000,000,000 / 240,000,000,000 / 60,000,000,000 / 6,000,000,000 / 200,000,000 / 20,000,000 / 10,000,000 / 1,000,000. | Strictly decreasing beyond eight would change the appendix. M-030 and M-033 invite debate before fixing prices. | OPEN |
| 03 | M-010 requires unique lowercase letters and digits | Nonempty ASCII. One ID per exact byte string via Keccak-256. [Adapter](../../browser/adapter/intent.mjs) limits names to 64 characters. [Contract](../../../../integration/local-console/UsernameTerms.sol) has no explicit maximum. | Review long-name usability, gas limits, permanence and any proposed reuse. A UI cap cannot constrain other clients. | OPEN |
| 04 | M-015, M-043 give other stakers the publication proceeds | 5,000 gross, 0 direct, 5,000 to eligible stakes. | Decide whether the first writer must wait for another staker. | OPEN |
| 05 | M-016 and M-032 describe direct likes. M-044 splits them. | 2,000 gross, 1,600 to the author's name, 400 to stakes. | Full direct would shift 400 per like from stakes to the author. Prose gives no explicit percentage. | OPEN |
| 06 | M-017 says original poster. M-032 and M-045 include stakers. | 4,000 gross, 2,000 to the author's name, 2,000 to stakes. | Full direct would shift 2,000 per reCAW. Decide whether future income follows the NFT or the original writer. | OPEN |
| 07 | M-042 recommends a follow price and split | 30,000 gross, 24,000 to the followed name, 6,000 to stakes. Once per ordered name pair. | Changing owners does not reset payment eligibility. No undo or repeat price agreed. | OPEN |
| 08 | M-013 and M-015 distinguish holding, staking and other recipients | Weight at execution by locked tCAW. Exclude all names of the payer address. Empty eligible pool reverts the whole action. See rounding below. | Compare payer-name exclusion, empty-pool deferral and stake snapshots. One controller may operate several addresses. | OPEN |
| 09 | M-006 caps messages at 420. M-043 leaves a placeholder. | Public post uses 1–420 Unicode scalars, valid UTF-8, ≤1,680 bytes. Preserve signed text. | Visible graphemes differ from scalars. Decide normalization and URL counting. | OPEN |
| 10 | M-011–014 bind control and assets to the NFT | New owner and epoch, same credit, principal, counters and relationships. Historical writer remains. An old post pays its name under the current target epoch. | Require receiver consent or pre-transfer warnings? Personal wallet assets stay outside the name. | OPEN |
| 11 | M-011 and M-019 call for inherited DM access and a free handshake | Excluded from the funded trial. Local encrypted history has separate recovery assumptions. | Test consent, metadata, missing ciphertext, device loss and key rotation. A transfer cannot retract prior plaintext copies. | OPEN |
| 12 | M-012, M-021–022, M-046–048 require durable records and separate media hosting | On-chain name state and publication logs. Frontends handle media. | [Clean rebuild](../../../../docs/DATA_AVAILABILITY_AND_REBUILD.md) needs retrievable payloads, original URLs and archives. A content hash alone cannot supply missing data. | OPEN |
| 13 | M-018, M-025 envision mostly sponsored activity and fast signing | Direct payer or optional sponsor. No extra relay charge. Ten-minute browser intents, maximum contract window 86,400 seconds. | Self-paid publishing departs from the gas target. Demonstrate independent funding, key migration and recovery without central overrides. | OPEN |
| 14 | M-005, M-023–027, M-029, M-049 and R2-007 separate display policy from protocol control | No privileged builder role proposed. Replaceable clients may filter their own views. Neither this proposal nor a successful build establishes renunciation. | Inspect the entire dependency graph and repeat withdrawal without the builder. Reject private fee diversion, protocol multisig, developer override and proxy control under the present proposal. | OPEN |

## Settlement and authority boundaries

- [TestCaw](../../../../integration/local-console/registration/sepolia/TestCaw.sol) issues 10,000 grants of 2,000,000,000,000 each from fixed initial inventory. One per calling address. Several addresses may belong to one person. [Registration](../../../../integration/local-console/registration/UsernameRegistration.sol) checks payment deltas and mints atomically.
- [FundedNames](../../../../integration/local-console/registration/lifecycle/FundedNames.sol) locks the registry and its payment token. Each branch awards the left side the floor of `(amount × leftWeight + carry) / totalWeight` in raw units and sends the rest right. Carry is a numerator remainder. Weight updates reset affected branches, including temporary payer exclusions. The tree has no 32-name limit. Exact ownership witnesses must cover every name in sorted ID order. The compatibility path may scan all active stakes. Gas limits remain relevant.
- [FundedWallet](../../../../integration/local-console/registration/lifecycle/FundedWallet.sol) binds the ledger, registry, token, chain, wallet, deployment domain, operation, nonce and time bounds. Current owner and target epochs are checked on execution where applicable. Reject same-owner reactions and repeat likes or reCAWs of the same type by one name on one post. [Build substitutions](../../../../integration/local-console/registration/sepolia/social-build.mjs), inherited wallet permissions, test-token distribution, signer custody and live runtime bindings need independent review.
- Relay acceptance, RPC availability, archive retention and website access are separate dependencies. No stage change follows from this arithmetic. The [host replacement exercise](../../review/acceptance.md#replace-the-original-host) remains outstanding.

## Reproduce the arithmetic

From the repository root with Node 24, run

~~~sh
node --test release/sepolia/continuity/decisions/reconcile.test.mjs
node release/sepolia/continuity/decisions/reconcile.mjs
~~~

The second command prints raw decimal strings. The calculator reads the recommended appendix amounts independently of the implementation. It predicts the nine [three-person checkpoints](../../review/acceptance.md) and the tests separately compare all seven saved [two-name rehearsal snapshots](../../funded-rehearsal.local.json). For exact-share fixtures it credits each recipient immediately. It rejects uneven splits needing tree replay. The isolated rounding test covers branch arithmetic only. The model uses symbolic names and takes the post-to-author mapping as given. It does not authenticate receipts, test a deployment, reproduce the lazy tree, establish independent operation or count as a community vote.
