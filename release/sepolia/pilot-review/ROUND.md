# Independent review of the funded pilot and later evidence

15 December 2026 · **PREPARATION** · 7 requirements incomplete · 14 decisions open · 0 of 12 public exercises accepted

[Original seven findings and 14 decisions](REVIEW.md) · [Earlier reviewer records](README.md) · [Pinned Git objects](revisions.json) · [Test grant accounting](limits/README.md)

**Start with the same pilot.** The code is `43e60b5b6f808963944c7a3ae13064eb0fa97d69` and the [report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82) is `33f64c8aff428106cf64d8d8c50bf042dec5d27e`. Its package SHA-256 is `0ad68d951098761d927c2e2199b5ec70d46592c5e9f72b322f8788073585618b`. No code in a follow-up experiment is silently part of those bytes. This review freezes a comparison set for independent reproduction. It makes no change to wallets, agreements, relay operation, contracts or public access.

## What to check next

All seven rows remain **INCOMPLETE**. The [older inventory](REVIEW.md) identifies the original evidence digests, dissent and requested review roles. The [new record](revisions.json) includes each follow-up’s exact parent, tree, file hashes and result hashes. Reproduce the rows independently. A matched Git object shows what the author wrote. It cannot establish the truth of a claim inside that object.

| Requirement | What the additional evidence shows | Independent work still needed |
| --- | --- | --- |
| publicDecisions | [Fee paths](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/90) compare the historical sink with a supply reduction and distinguish the original writer from the current name. The sink gains exactly what the payer loses. Supply stays fixed. | Name holders, writers and stakers should compare Q1–9 with both primary texts and publish counterexamples and dissent. This trial chooses a recipient. No community ratification is inferred. |
| reproducibleBuild | WD-27 reproduced the four contracts. Both capacity and consent studies bind to SHA-256 `7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7`. All seven branches are pinned below. | Rebuild on a separate installation. Record exact compiler, library locks and binary digests, including any locally different Ethrex. Keep the different gas observations from the original review. |
| contractsAndAuthority | [Last grant](limits/README.md) covers the fixed allocation and subsequent exits. [Consent records](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/89) record that cancelling an agreement leaves separate NFT and token permissions in place. | Review source, compiled effects, immutable configuration, ML-DSA dependencies, operator permissions and resource requirements independently. No change to ERC-721 authority or new grant issuer is proposed here. |
| accountingAndTransfer | [ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/83#issuecomment-7735914673) reproduced the bounded optional agreement. Current gifts still transfer whatever the name controls at execution. At the grant limit a new owner without a grant could withdraw 40,000 tCAW. | Test the actual gift and agreement paths separately, equal totals with different stake, accrual, cancellation, seller return at a new epoch and the lifetime counters. Decide which terms suit Q10. Contract and smart account agreement support remains open. |
| browserAndRelay | [Return by name](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88) used two local readers, a new process and different payer. An incomplete 64-block search did not resend. A complete local search established the name’s current owner and allowed a 111,000 tCAW exit in a separate fixture. | Repeat on a separate machine with an independently chosen end pin and independently held history. Use separately operated sponsors. Verify direct exit without the original website. This exercise still requires user-held authorization material. |
| deploymentPlan | [Capacity](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/87) uses disposable 31337 envelopes and historical rules. The test asset rejected a creation under the disposable chain ID. Reading 2.5 test ETH at height 12,342,872 establishes a past state under stated pins only. | Independently authenticate a recent checkpoint, re-evaluate relevant account state and custody, reproduce conditional costs, check deployed effects if ever authorized and keep deployment, participant and sponsor budgets separate. No public envelope is prepared here. |
| reviewDisposition | [Six blocks](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/85) compare both gas measurements and 1,028 ordered receipts. Earlier independent observations remain 94/96, with one failed prerequisite and eight skipped supplementary cases. | Reproduce the two changed gas measurements and three linked transitions on independent inputs. Disclose skipped and inconclusive checks. Reviewers must authenticate their own evidence, keys and policy. No approval or standing authority is conferred. |

## Read the results together without adding unrelated balances

- **Gift or agreement, Q10.** The six ordinary transfers from an initial 80,000 tCAW review could yield 76,000, 80,000 or 85,000 in those scenarios. These numbers are examples. No lower or upper bound is promised. The [optional agreement](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/83) is an isolated local choice for ordinary accounts. It makes no mandatory market or decision. Of 38 exercised cases, 30 refused. In [the follow-up](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/89), every refused execution still debited the submitter for gas. The separate approval cleanup was an explicit action.
- **Fees, Q1–9.** The pinned trial accepted 65 lowercase letters even though the local entry form stopped at 64. With eligible stake at 1 to 3, a like paid 1,700 to the current name and 300 to the other staker. A reCAW paid 2,500 and 1,500. The historical writer’s personal wallet received zero in this example. Follow links persisted through both changes of control. The linked withdrawal was 124,700. Changing weights could shift two smallest units over three posts without changing total backing. Review the exact assumption before adopting a split.
- **Privacy and durability, Q11–12.** Public state reconstruction says nothing about message secrecy. No missing record, CID or inaccessible archive proves that a message was absent. The local header chain, witness inventory and scoped state proof checks do not demonstrate permanent media retention. A new device still needs a legitimate way to authorize its own actions. Do not send any account recovery material.
- **Sponsorship and neutrality, Q13–14.** Separate endpoints do not prove independence. Geth and EELS produced the compared receipts, with Ethrex checking the payload only. Four linked blocks came from one pinned archive. The original source of trust and independent custody remain open. A relay may fail even when a transaction was included. Preserve the request and locate it before authorizing anything new.

## Reproduce the comparison

Use a clean checkout of this review with line endings preserved, Node 24.20.0 and Git. Review the source beforehand. The initial fetch below uses a fresh disposable directory. It does not alter the working checkout. You may use an independent mirror containing these exact commits instead. The checker does not run any code from the comparison branches.

~~~sh
set -eu
out=$(mktemp -d)
objects="$out/objects"
git init -q --bare "$objects"
git -C "$objects" fetch --depth=6 --no-tags https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social.git \
  refs/heads/review/funded-consent:refs/review/83 \
  refs/heads/review/consecutive-gas:refs/review/85 \
  refs/heads/review/pilot-evidence:refs/review/86 \
  refs/heads/review/sepolia-capacity:refs/review/87 \
  refs/heads/review/return-by-name:refs/review/88 \
  refs/heads/review/consent-records:refs/review/89 \
  refs/heads/review/fee-paths:refs/review/90
r=release/sepolia/pilot-review
export CAW_REPORT_CLONE="$objects"
node --test "$r/index.test.mjs" "$r/revision.test.mjs" "$r/limits/limits.test.mjs"
node "$r/revision-check.mjs" "$objects" > "$out/compared.json"
~~~

Obtain the [public Q10 response](https://api.github.com/repos/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/comments/7735914673) independently. Save its JSON as `$out/q10.json`. Leave private material out. The default check records this optional comparison as `NOT_RUN`. The second check compares the public account label, ID, reviewed source and LF-normalized body digest. It does not authenticate a real-world identity or reproduce the reviewer’s test machine.

~~~sh
node "$r/revision-check.mjs" "$objects" "$out/q10.json" > "$out/with-comment.json"
sha256sum "$r/revisions.json" "$out/with-comment.json"
~~~

- Comparison list SHA-256 `9d5b3678e221300ff4a6ebdcef38833c2bf7109d312b1906f88f620af565a55b`.
- With the pinned public response, output SHA-256 `48a739b161106b5b14259a7b93489fbb88799dd5e7fb416a70999c509817ab53`.
- The check binds 63 changed files from seven reviews, checks the original register using the unchanged stage evaluator and reconciles test-token supply, payees, prior authorization records, recovery, receipt totals and the budget table. It does not rerun every historical workload. Use the respective instructions for those. [Exercise 10,000 grants](limits/README.md) independently as well.
- Stop on missing commits, moved references, changed bytes or unexpected results. Report the precise revision, chosen source, environment, starting trust, first divergence, failed or skipped steps and scope. No signing request, operator credentials, DNS instructions, live contract or money transfer belongs in this review.

## Exact comparison set

| Review | Source | Reader |
| --- | --- | --- |
| [#83](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/83) | `65566e61e982ed49d3587c7fefdee7c9beaf4042` | [Optional terms](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/65566e61e982ed49d3587c7fefdee7c9beaf4042/experiments/funded-consent/README.md) |
| [#85](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/85) | `b8de209b99eed81887318a874c4b4d8bddd83c2c` | [Receipt and gas comparison](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/b8de209b99eed81887318a874c4b4d8bddd83c2c/release/sepolia/replay/dimensions/README.md) |
| [#86](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/86) | `2e22226aef9a577017129c3e712d279675f44c0c` | [Original disposition](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/2e22226aef9a577017129c3e712d279675f44c0c/release/sepolia/pilot-review/README.md) |
| [#87](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/87) | `691e12ddc2f1faca479dc8535c03a288eb39b469` | [Historical capacity](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/691e12ddc2f1faca479dc8535c03a288eb39b469/release/sepolia/compatibility/README.md) |
| [#88](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88) | `c0b37f4e70a7ddd4e7eacb8ae68ebeec94ae13a2` | [Recover by name](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/c0b37f4e70a7ddd4e7eacb8ae68ebeec94ae13a2/release/sepolia/return-by-name/README.md) |
| [#89](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/89) | `42a0138ffbb9966cdd49265d0da709424d6fb70b` | [Refused agreements](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/42a0138ffbb9966cdd49265d0da709424d6fb70b/experiments/consent-review/README.md) |
| [#90](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/90) | `1290cc8131d5b2ea99d35dfcedd98c186b086951` | [Fee and stake paths](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1290cc8131d5b2ea99d35dfcedd98c186b086951/experiments/fee-paths/README.md) |

The two websites have their own release packages. Publishing an approved reading site requires no change to this review or its formal stage.
