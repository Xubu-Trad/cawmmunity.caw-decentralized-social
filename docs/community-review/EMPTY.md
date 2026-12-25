# What would a refund undo?

[WD-27 proposed](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109#issuecomment-8079178753) returning the **whole** charge and leaving no action when a required staking share has no recipient. Refusing before charging remains the simpler baseline for review. Both policies can leave the same account state. Only refusal avoids even staging a charge.

This [offline calculation](empty.mjs) addresses questions 04 and 08. No contract, transaction or permanent fee rule changed. The [appendix](../../sources/primary/manifesto-pinned.md) supplies the four splits. The alternative reading that gives the full like or reCAW fee to the original poster remains open. There would be no required pool payment on those two actions under that reading.

## Start with 30,000 trial CAW and no eligible stake

Each row starts again from the same balance. Values are in whole units. A full return happens inside the calculation, with no external transfer, reserve, later claim or trusted refund operator.

| Requested action | Price | Refuse now | Return all and cancel | If only the staking share came back |
| --- | ---: | --- | --- | --- |
| Post | 5,000 | No debit | Return 5,000 | Post published for free |
| Like | 2,000 | No debit | Return 2,000 | Like recorded, author receives 1,600 |
| reCAW | 4,000 | No debit | Return 4,000 | reCAW recorded, author receives 2,000 |
| Follow | 30,000 | No debit | Return 30,000 | Follow recorded, target receives 24,000 |

The last column is a counterexample. It changes the price, the recipient or both. Under the first two choices every balance stays put, there is no new action, no staking carry and no change to the **social action** nonce. If a network transaction was submitted, a gas charge or an outer transaction nonce could still be consumed. The calculation makes no gas estimate. A late interruption is a separate case. An unknown delivery is never evidence of a refund.

An example illustrates the other unresolved decision. If only another name controlled by the payer stakes, excluding by owner still refuses the like. Excluding by name pays that other name 400. An independently owned stake would also qualify under the first rule. These choices require a fresh review before changing who gets paid.

## Repeat with Node 24

~~~sh
cd docs/community-review
node --test ./*.test.mjs
node empty.mjs | cmp - empty.json
node review.mjs
~~~

[Tests](empty.test.mjs) cover 576 combinations of action, empty or positive stake, shared ownership, eligibility rule, allocation reading, return policy and balance just below, at or above the price. They also check bounds and [exact output](empty.json). No user identity, node or token is needed. See the [waiting balance comparison](DEFERRED.md) for an alternative with very different incentives.

Please attach contrary cases or a preferred refusal rule to [#109](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109). Separate the trial choice from any permanent rule. The [review record](round.json) remains unchanged.
