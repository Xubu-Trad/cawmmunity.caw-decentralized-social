# Who gets the first 5,000 if nobody else has staked?

[WD-27 asked for the same entry and exit replayed three ways](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109#issuecomment-7906962377). The surprising result is that waiting to withdraw can leave exactly the same payout. Waiting to **earn** changes who gets paid, but the answer still depends on when the next action lands.

**Proposals for questions 04 and 08. No contract or release change.** The existing funded trial refuses the first post when there is no eligible stake. No 5,000 is taken then. This [offline comparison](deferred.mjs) instead supposes the writer can publish and the whole 5,000 stays in a reserve. No operator can assign or withdraw it in this model. This assumption needs agreement. The [manifesto, v and appendix b](../../sources/primary/manifesto-pinned.md) specify the post allocation but leave this case open.

## Repeat the observation

The writer X posts at block 0. A separate holder stakes 100 at block 2. A second holder stakes 20,000 at block 10. Y follows a name in block 11. The target still receives 24,000 out of 30,000. The table tracks only the 6,000 for eligible stakers plus any of the earlier 5,000 released on that action. The late holder requests a full exit in the next block. Display amounts below are rounded to two places. [Exact results](deferred.json) use decimal strings of 18-decimal base units.

| Treatment | Late holder from 6,000 | Late holder from reserve | Total to late holder | Still waiting | Principal free at block |
| --- | ---: | ---: | ---: | ---: | ---: |
| Immediate or wait one block to earn | 5,970.15 | 4,975.12 | 10,945.27 | 0 | 12 |
| Wait two blocks to earn | 0 | 0 | 0 | 0 | 12 |
| Same two-block rule, follow moves to block 12 | 5,970.15 | 4,975.12 | 10,945.27 | 0 | 13 |
| Delay withdrawal by two blocks | 5,970.15 | 4,975.12 | 10,945.27 | 0 | 14 |
| Four future qualifying fees | 5,970.15 | 1,243.78 | 7,213.93 | 3,750 | 12 |

* **Age at release.** Test each deposit separately. A mature dust deposit must not qualify a just-added 20,000. In the second row the 100 stake earns all 11,000. Age delays the opportunity and can still give a sole eligible name everything. Freezing eligibility at the original block would leave no possible recipient. A transfer also needs an explicit decision about whether age travels with the name.
* **Delay on exit.** It keeps the principal committed. It does not undo the fee already credited. With four releases and a two-block exit delay, the later holder earns about 3,731.34 of the reserve if still eligible during the delay, versus 1,243.78 if excluded on request.
* **Four releases.** Divide the remaining reserve by the remaining opportunities, rounding down. Release what is left on the last one. Only a successful fee with an eligible reserve recipient advances the count. No subsequent traffic means the 3,750 can stay there permanently. Staying through all four pays the late holder 4,975.124378109452736320 from the reserve, one base unit more than a single immediate release because each split is rounded separately. This is a fee-count example. A clock-based stream would need its own accrual and claim rules.

## Constraints the numbers can hide

1. Keep the original writer excluded from their own reserve. Exclude the new payer separately from the new fee. If X is the late staker, X gets none of the old fee. If Y is the late staker, Y gets none of the follow fee. A single queue with only the last payer loses this distinction. The model uses distinct controller labels, which cannot identify one person with multiple addresses.
2. For the added follow, if no current stake qualifies the follow fails without charge and no reserve moves. In the additional traffic examples the next three actions are posts by Y. The model contains one original reserve and two leaves. It does not define a queue of arbitrarily many writers or allow the next action to decide who withdraws stranded money.
3. Each fee plus the old reserve must equal direct payment plus both staker allocations plus the remaining reserve. The first leaf takes its floor and the second takes the balance, using the [earlier local comparison](TIMING.md). Leaf order, fractional carry, withdrawal of residuals and an efficient bound on work per payment remain open. A new policy must not create an owner-only sweep, require a privileged keeper or depend on looping over every past writer.

## Reproduce and challenge

From the repository root with Node 24 and no network or funded account:

~~~sh
set -eu
node --test docs/community-review/*.test.mjs
node docs/community-review/deferred.mjs | cmp - docs/community-review/deferred.json
node docs/community-review/review.mjs
~~~

A second [comparison of refusal and full return](EMPTY.md) follows the direct payment and social action nonce through empty pools.

The [tests](deferred.test.mjs) cover 384 combinations of deposit age, installment count, payer, stake size, withdrawal and payment timing, plus small reserves, failed payments, top-ups and exact output. These are alternative arithmetic choices. The [versioned decisions](round.json) and [review procedure](README.md#a-proposed-public-decision-procedure) are unchanged. Please record a counterexample or objection on [#109](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109). In particular, if no later fee ever arrives, should the first post fail up front or should its fee remain committed indefinitely?
