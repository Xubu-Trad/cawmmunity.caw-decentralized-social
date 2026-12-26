# Who decides what a name carries?

**Open discussion · 26 December 2026 UTC.** The website is a hosted preview. All 14 choices below remain open for both trial and permanent use. The [16 source conflicts](../../sources/SPEC_CONFLICTS.md), [funded rules](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/review/rules-v1.md), [manifesto](../../sources/primary/manifesto-pinned.md) and [recovered R2](../../sources/primary/r2-message.txt) are the starting points. A reviewer can agree with a measurement and disagree with the rule it implements.

If you have time for one question, try this. A holder pays to post from their first name. They stake under their second name. **Should they receive part of their own fee?** In the historical relay experiment the answer was yes. In the funded candidate the answer would be no. Say which interpretation you support, what would be unfair about it, and how someone else could check your answer. No account, asset or wallet is needed.

[What the three-block staking test changes](TIMING.md) · [All 14 reviewer positions and open decisions](TIMING.md#fourteen-questions-still-open) · [The five setup steps in the burn experiment](C001.md) · [What would a full return undo?](EMPTY.md) · [Can an empty pool wait?](DEFERRED.md)

[Public readings and unresolved objections](READINGS.md) · [Check the record](readings.mjs) · [Track open questions and earlier dissent](DOCKET.md) · [Compare the last indivisible units](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/3877b7d4a70962a50f4015aa79b3bbe9065389f2/release/sepolia/replay/block-range/logbook/CARRY-ORDER.md)

[When a name comes back, can an old permission come back too?](AUTHORITY.md) Compare the existing demo’s answer with open questions about conversation history and migration. The comparison includes a transfer back to the original device and an example of how a copied balance could count twice.

## Six decisions that affect holders

| Rows | What we know | What would change the rule |
| --- | --- | --- |
| 01–03 · Registration · C-001, C-003, C-013 | L36 specifies the zero address. The [original-token packet](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/docs/C001_REGISTRATION_DECISION_PACKET.md) records rejection. The local exercise checks exact credit at `0xdEAD000000000000000042069420694206942069`. Supply stays constant. | Keep original-token minting blocked unless the literal route works or a clearly identified change wins agreement. Do not call the alternate credit proof of destruction or loss of access. Resolve the 8+ price plateau, length limit, expiry and reuse separately. [Review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/1#issuecomment-6785253587) |
| 04–07 · Charges and recipients · C-002, C-003, C-007 | In whole trial units the appendix gives 5,000 to eligible stakes for a post, 1,600 direct plus 400 to stakes for a like, 2,000 plus 2,000 for a reCAW and 24,000 plus 6,000 for a follow. L55 and L58 instead support full payment to the poster. | Decide whether a future payment follows the name after transfer or stays with the original writer. Preserve historical authorship either way. Agree on all prices, splits, repeated actions and a fresh review when the recipient changes. |
| 08 · Distribution · C-007 | In [the historical three-name probe](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/submission/ROUTES.md), excluding only ID 1 leaves ID 2 eligible even though both share a holder. Two independent floors leave one base unit. | The local candidate excludes all names of the payer address, rejects an empty pool and assigns the floor to the left branch with the balance to the right. Carry applies only under unchanged relevant weights. Compare adjacent posts, restaking, a last eligible holder leaving, a payer changing owner and distinct addresses with one controller. [Objection and review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/5#issuecomment-6717782194) |
| 09 · Text · C-004 | L32 says 420. L138 leaves a placeholder. The trial counts valid UTF-8 Unicode scalars. 420 precomposed accented letters and 420 decomposed pairs can look identical while the latter count as 840. | Decide scalar versus visible cluster, normalization, URLs, CRLF, control characters and invalid input. Never silently change authorized bytes. [Independent boundary comparison](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/8#issuecomment-6721358137) |
| 10–12 · Transfer, private history and media · C-005, C-006, C-014 | The [offline trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/block-range/logbook/custody-witness.md) checks public writing and economic continuity. L40–41 includes messages. L65 calls for a free trustless handshake. The hosted Journal and Whispers are public. | Keep private messaging off. Obtain informed sender and buyer decisions about inheritance. Test prior history on a new device without the builder, former owner denial of fresh keys, rotation after resale, unavailable operators and missing media. A prior reader can keep copies forever. Future-only access needs explicit agreement as a change. |
| 13 · Migration and writes · C-008, C-009, C-016 | [The two-route test](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/submission/ROUTES.md) leaves uncertain delivery unresolved. [The wallet trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/replay/submission/METERING.md) still has one unexplained historical gas difference. Existing migration review is [partially supported](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/15#issuecomment-6768960043). | Review self-submission, gas payer, vendor-independent contract wallets, replay, precommitment and voluntary movement to an immutable generation. Demonstrate exact conservation, no duplicate ownership and conflict handling after compromise. Never use an administrator, hidden key, proxy or multisig to decide who is legitimate. No post-quantum guarantee. |

**Row 14** covers C-010, C-011, C-012 and C-015. Demonstrate replacement of the domain, frontend, writer, archive and builder. Document any moderation separately and inspect every dependency for powers that would prevent exit. The [public exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/review/acceptance.md) is unrun. No public pilot, real funds, official designation or deployment authority follows from this review.

[Compare the 42 character examples](CHARACTERS.md). Try a post, hand the name to a different controller and read the original bytes from the restored book. The two whitespace disagreements, the counting unit and the resource bound remain open.

### Try two different readings

The [executable comparison](choices.mjs) uses 18 decimal places and the two-leaf example in the [saved results](example.json). In a 5,000-unit post paid by ID 1, the other names have weights 1 and 2.

| Policy | ID 2, same holder | ID 3, another holder | Unassigned |
| --- | ---: | ---: | ---: |
| Historical name-only exclusion, floor twice | 1,666,666,666,666,666,666,666 | 3,333,333,333,333,333,333,333 | 1 |
| Name-only exclusion, first split with carry | 1,666,666,666,666,666,666,666 | 3,333,333,333,333,333,333,334 | 0 |
| Exclude the paying address across names | 0 | 5,000,000,000,000,000,000,000 | 0 |

Values are base units. The second row is a hypothetical change for comparison. The checker also compares three successive allocations, zero other holders, direct versus split payments, decomposed text, multi-code-point emoji and line endings. It is a bounded illustration, with no transaction or signing capability.

## A proposed public decision procedure

1. **Agree on the procedure first.** Invite holders, implementers, operators and dissenting reviewers. Ask who should participate, how to handle repeated identities or common control, how much notice is needed, what constitutes agreement and how to appeal. A suggested initial window is 14 days after a complete proposal is posted, with translations and extension on request. Neither the duration nor a quorum is established. An elapsed window confers no consent.
2. **Freeze the question.** List the rule number, original lines, proposed wording, alternate wording, scope, expected user harm and benefit, tests, version, package digest and known conflicts. [This register](round.json) covers the rules under research revision `dffd3e27045c9556afc1f007d270879b4be7a08e`. The proposal file's SHA-256 is `9de0f40c10143465d45448921d918582e30676ac2fcd156484b70f0effafeef8`. Verify it separately, use LF files and retain the previous version. A change requires a new round and a record of prior dissent.
3. **Reproduce independently.** Require a clean build and an independent reading of each disputed outcome. Ask who operated the node, archive and clock, how starting trust was obtained, and which dependencies are shared. Record the first refusal, what was withheld, how it recovered and the limits. State whether the reviewer reused the same code or implemented the check separately. Never post credentials, private archives, challenge transcripts or identities of other users.
4. **Record dissent publicly.** Use one linked comment per change of position. Record objections, replies, reproduction results, failures and abstentions in order. Invite the objector to say whether a response resolves the concern. Keep the original text and unsuccessful evidence. A reply alone leaves the objection open. Publish an independently retained copy of the record with UTC and fingerprints so loss of this tracker does not settle the outcome.
5. **Separate decisions.** Publish a proposed disposition for each row including the minority position, alternatives considered, exact evidence and any outstanding appeal. Invite independent checks of the disposition against the agreed procedure. Record trial use and permanent adoption separately. An unresolved safety objection stays visible. No participant, maintainer, test count, poll, repo merge or silence grants activation.
6. **Review release separately.** Once the process itself is agreed, publish the complete immutable candidate and obtain explicit agreement on that exact build through the agreed process. A changed input, new adverse evidence or unresolved objection reopens the affected review. Obtain separate deployment authorization independently. This proposal supplies neither.

## Reproduce the comparison and inspect feedback

Node 24.20 with Unicode 17.0 was used. From this directory, no installation or network is needed. The optional final command takes a separate clean checkout at the named research revision.

~~~bash
node --test review.test.mjs
node review.mjs
node choices.mjs | cmp - example.json
# Verify the other checkout and its draft before comparing it.
rev=dffd3e27045c9556afc1f007d270879b4be7a08e
test "$(git -C "$RESEARCH" rev-parse HEAD)" = "$rev"
node review.mjs --check-draft "$rev" "$RESEARCH/release/sepolia/review/rules-v1.md"
~~~

[The audit](review.mjs) checks pinned local source files, proposal coverage and the [draft digest](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/dffd3e27045c9556afc1f007d270879b4be7a08e/release/sepolia/review/rules-v1.md). The original eleven references and the [33 recorded observations](READINGS.md) are **context only**. Some overlap. The empty input means feedback for this proposed round has not been imported. It does not imply zero objections. Use an independently retained public transcript and verify author, links, text, identity, time, shared interests, completeness and the actual checkout yourself. No script can settle those.

For optional local tracking, keep a JSON array with one object per public event. Use exactly the fields below. All fields except an unused `repliesTo` are strings. The GitHub link format is only a sample tracker for this repository. Retain evidence from other channels too, including dissent and reproducibility failures.

| Field | Content |
| --- | --- |
| round, prior | SHA-256 of round.json and the previous audit head. The first prior is the round digest. |
| row, scope | Two digits 01–14 and trial, permanent or process |
| kind | objection, response, withdrawal, support, reproduction, failure or abstention |
| by, link | Public GitHub handle and exact project issue or PR comment permalink |
| repliesTo | Original unresolved issue comment link for response or withdrawal. Otherwise JSON null. |

~~~bash
node review.mjs --feedback "$EVENTS" "$ROUND" "$PRIOR_COUNT" "$PRIOR_HEAD"
~~~

Begin at count zero and `PRIOR_HEAD=$ROUND`. After checking a new event, keep the returned count and head outside the tracker. On the next run supply the **entire** array and independently saved previous count and head. The checker detects reordering or deletion of the protected prefix and rejects duplicate links or recycling the cited historical reports as endorsements. A withdrawal must carry the original handle and cannot withdraw a failed trial. Local files can be fabricated. The result always leaves agreement unestablished and release disabled.
