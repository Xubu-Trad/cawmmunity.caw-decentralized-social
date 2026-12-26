# The first writer, the last staker and the next owner

[WD-27 used the funded portal](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/108) and [offered a reading of all fourteen questions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109). The report of a local Anvil run belongs to WD-27. Our [comparison](timing.mjs) is a small integer model of alternatives. It does not use their chain, attest to their balances, modify a contract or count their comments as a vote. The versioned [round](round.json) and [proposed agreement process](README.md#a-proposed-public-decision-procedure) remain unchanged. Add objections and evidence on [#104](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/104).

[Follow-up to WD-27 on the first 5,000](DEFERRED.md) compares all three proposals against the same follow and exit.

## What changes a payout?

A holder already has 100 staked. Another stakes 20,000 at block 10. Someone else pays 30,000 to follow a name at block 11. Neither staker is the payer. The followed name receives 24,000 and 6,000 goes to the two eligible leaves. The new staker requests a full exit in block 12.

| Proposed treatment | New stake earns | Old stake earns | Can the 20,000 leave in block 12? |
| --- | ---: | ---: | --- |
| Immediate eligibility | 5,970.149253731343283583 | 29.850746268656716417 | Yes |
| Wait one block after entry | Same | Same | Yes |
| Wait two blocks | 0 | 6,000 | Yes |
| Only require three blocks before exit | 5,970.149253731343283583 | 29.850746268656716417 | No |

Here a delay of two is satisfied at height 12. If the follow moves to 12 and exit to 13 the immediate payout returns, even with the two-block delay. An exit lock keeps principal at risk for longer without changing the split. A wait measured in blocks cannot determine how long a controller intended to participate. A longer delay also affects ordinary holders. Time weighting would need rules for top-ups, partial exits and transfers.

[The local experiment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8b72ffb1769c0aa03cd551c8114302febefa04cf/integration/local-console/registration/lifecycle/FundedNames.sol) splits integer base units at each tree branch. These examples put the older stake on the left with no prior remainder. Reverse the two leaves and the newer leaf receives one base unit less. Carrying the numerator reproduces one combined division while weights stay fixed. The current tree clears a branch's carry when weights change. A carry numerator is not a spendable balance. Ownership exclusion covers the payer's names, not different addresses someone might control. This two-leaf calculation makes no claim about arbitrary trees.

## Who receives the first post fee?

With nobody eligible, the current experiment refuses the post and charges zero. Under a proposed reserve the first post could be published immediately for 5,000. In the example the excluded controller cannot collect under another name. The 5,000 can then wait indefinitely, or the first unrelated eligible stake can take it all. A real proposal would have to specify whether exclusion follows the original controller after a sale, how long the reserve lasts and what happens if nobody qualifies. No operator receives the leftover.

## An NFT sale and an ordinary transfer are different actions

At listing time a name has 74,200 liquid. A plain transfer carries all of it if it is still there, and zero if the seller withdrew it first. Both are consistent with credit following the name. The [settlement example](timing.json) compares a buyer's minimum liquid and minimum stake separately at the instant control changes. A difference of one base unit stops that hypothetical sale. The existing transfer remains available. A preview alone is never a price guarantee. Earnings already in credit are counted once. This is neither a live marketplace nor an added permission on transfers.

## Fourteen questions, still open

The source lines and conflict IDs are in [round.json](round.json). Each entry below identifies the feedback from #109 and the remaining check or decision.

| Row | WD-27's reading | Outstanding question or evidence |
| --- | --- | --- |
| 01 | Trial sink acceptable for practice | [New independent record check](C001.md). A debit to a nonzero sink does not establish a credit at zero or lower supply. Agree a change explicitly if the literal requirement cannot be met. |
| 02 | Eight draft name tiers match appendix b | Keep the tiers visible before a debit. The appendix invites debate. State the release denomination, rounding and change process. |
| 03 | Character set specified, maximum unclear | A browser maximum cannot enforce a consensus limit. Agree bounds and reject invalid signed names without silently rewriting them. |
| 04 | Post distribution fits, empty pool blocks the first writer | Compare refusal with reservation above. Name who can collect and when. |
| 05 | Prefer appendix 80/20 on likes | Compare 1,600 to the name and 400 to the pool with 2,000 entirely to the author. The main text and appendix still need reconciliation. |
| 06 | Prefer appendix 50/50 on reCAWs | Compare 2,000 per side with 4,000 entirely to the author. Confirm who receives income on a post after the name changes hands. Preserve original authorship. |
| 07 | Prefer appendix 80/20 on follows | Compare 24,000 to the followed name and 6,000 to eligible stake. Define unfollow, repeat charges and duplicate submissions. |
| 08 | Eligibility timing unresolved | Compare the adjacent-block cases above, split ownership and remainder behavior through transfers, exits and re-entry. |
| 09 | Accept 420, keep signed bytes | Decide whether length counts UTF-8 bytes, Unicode scalars or graphemes. Check combined marks, emoji, invalid sequences, URLs and normalization at the same boundary on every reader. |
| 10 | Transfer credit with safeguards | Disclose the live position before deposit and transfer. Test outside transfers separately from voluntary sale minimums. |
| 11 | Both handoff and privacy required | Define which ciphertext, keys and metadata transfer. Show recovery on a clean device with relays offline, distinguish retained plaintext from access to future messages. Private messaging stays off. |
| 12 | Event logs alone fall short | Require durable, independently retrievable post bytes, explicit storage costs and proofs across outages. A particular storage vendor cannot become mandatory. Separate optional images from required history. |
| 13 | Self-paid writes deviate | Show who pays the native cost, terms, fallback and final receipt. Demonstrate interchangeable delivery paths and mark self-pay as an explicit deviation wherever used. |
| 14 | No privileged role found in the prototype | Inspect bytecode, dependencies, relays and actual control at the proposed revision. Plan key and algorithm migration without a master key or silent upgrade. Require public peer review and an explicit release decision. |

**Migration deserves a separate test.** Define the authorization domain, last accepted height of an old proof, replay protection across versions and a holder-controlled path if an old device disappears. Preserve historical verification and withdrawals. A rescue key, changeable implementation, proxy, privileged approval list or migration by silence conflicts with the review standard. None of those mechanisms is added here.

## Reproduce

Use Node 24 at the repository root. The [raw comparison](timing.json) expresses all token amounts in base units, with no network or signer.

~~~bash
set -eu
node --test docs/community-review/*.test.mjs
node docs/community-review/timing.mjs | cmp - docs/community-review/timing.json
node docs/community-review/choices.mjs | cmp - docs/community-review/example.json
node docs/community-review/review.mjs
~~~

A different observation, an objection and a decision belong in different records. The [original review](README.md) retains the objections until the people who raised them report a resolution. There is no count of approvals here and no automatic release threshold.
