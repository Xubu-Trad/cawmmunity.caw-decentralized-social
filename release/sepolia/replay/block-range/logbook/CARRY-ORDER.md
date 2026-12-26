# Can staking order change the last few units?

**Yes in this recovery reader.** Given exactly the same eligible stakes and the same payer, putting the names into the tree in a different order can change a payout. Every amount in these examples is accounted for. The difference is who receives the indivisible units.

[Existing reader](rewards.mjs) · [Independent arithmetic for two recipients](carry-order.mjs) · [Results](carry-order.local.json) · [Tests](carry-order.test.mjs) · [Community discussion](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/108)

## Example

A stakes 1, B stakes 2 and the payer's name P stakes 11 trial CAW. P cannot collect its own payments. Allocate 5,000 trial CAW three times. A's exact proportional share across this run is 5,000. An atom here is 10⁻¹⁸ trial CAW.

| Initial staking order | A, relative to 5,000 | B, relative to 10,000 | Total paid to P |
| --- | ---: | ---: | ---: |
| A B P | exact | exact | 0 |
| A P B | −2 atoms | +2 atoms | 0 |
| B P A | +1 atom | −1 atom | 0 |

A and B share a two-leaf branch in the first row. Removing and restoring P's weight temporarily leaves that pair alone. Its remainder can carry to the next split. In the other rows the weight change clears the remainder at the branch that divides the two eligible stakes. The left child gets the integer quotient. The right child gets what remains.

## Scope and reproduction

Run from this directory with Node 24. No chain, network, wallet, signing, private inputs or npm install. The experiment invokes the existing Distribution code. The second calculation uses one formula for a retained division remainder and another for per-payment flooring. It does not inspect any tree node. Both formulas handle exactly two eligible names with at most two additional, excluded payer names. They are limited checks of that implementation choice.

~~~sh
node --test carry-order.test.mjs
node carry-order.mjs | cmp - carry-order.local.json
~~~

The matrix covers all 2 + 6 + 24 staking orders of these populations, four nominal pool shares, six choices for each stake and runs of 1, 3 and 17 payments. The 13,824 histories are grouped by the same full population, weights, charge and length. 848 out of 1,296 groups changed A's total with order. The largest spread was 17 atoms within this sample. This is not a general bound or a frequency estimate for users. Comparing to a single floor for A alone also counts the effect of giving A the complement instead. The test reports that comparison separately.

On 26 December the five test groups ran in memory in V8, using Distribution at 9e5b11c1 with a local assertion adapter. The Node commands above are for reproduction. Both settlement schedules agreed with the formula at every step. A separate handoff changes the owner to the payer while earlier earnings are pending. Its new reward from that payer is zero. Unstaking returns principal and earned credit, and the name can earn again under a different owner. This does not test a wallet transfer, gas or a contract call.

## Decision needed before irreversible use

The [manifesto](../../../../../sources/primary/manifesto-pinned.md) asks for proportional payment to other stakers. It does not choose which name receives the last atom or say what happens to a remainder when an excluded stake returns. The trial contract's [_setWeight and _allocate](../../../../../integration/local-console/registration/lifecycle/FundedNames.sol) make this a concrete question. This result concerns reader arithmetic only. It supplies no independent contract execution evidence.

* Keep the current tree rule and disclose the dependence on order, including compaction after a full exit.
* Require order-independent totals for a fixed eligible set. Specify how to carry debt across transfers, eligibility changes and exit without creating an unowned balance or allowing one party to choose the rounding winner.
* Propose another explicit rule. Give exact before and after amounts in the three rows, then show an exit, a transfer and the empty pool.

[Conflicts C-002 and C-007](../../../../../sources/SPEC_CONFLICTS.md) stay open. The [recovered R2](../../../../../sources/primary/r2-message.txt) calls for public contribution, review and agreement. No rule, authority, fee or release decision changed here.
