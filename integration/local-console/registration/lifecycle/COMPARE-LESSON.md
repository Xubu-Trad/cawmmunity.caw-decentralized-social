# Can the name pay out what the offline example shows?

**Priority 1 · Independent recovery is on hold / not yet independently witnessed.** This extra test uses a new local chain, fictional balances and the [same operator's sample](../../../../release/sepolia/replay/block-range/logbook/return-lab/ONE-NAME.md). No schedule, registration, data request, or change to [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Public Sepolia, real wallets and payments stay disabled.

## Run without a wallet

Use a disposable Linux copy with Node 24.20.0 and Anvil 1.5.1. Prepare the two pinned dependency sets in a separate setup step. The local check below assumes a trusted machine, an isolated workspace and only loopback networking. No URL, participant data, wallet extension, account key, real chain or sign-in is needed.

~~~sh
cd integration/local-console
npm ci --ignore-scripts --no-audit --no-fund
cd registration
npm ci --ignore-scripts --no-audit --no-fund
# Disconnect external interfaces before executing the tests.
node test-payment-evidence.mjs
node test-funded-actions.mjs
node lifecycle/compare-lesson.mjs
~~~

The [test](compare-lesson.mjs) starts its own process on an ephemeral loopback port. It checks for chain 1337, height zero and zero managed accounts before seeding the local state. The test runner controls every fictional sender through Anvil's automatic impersonation option. It sets the captured token code and initial storage. Never expose the test node. The result checks the contracts’ arithmetic and caller rules only. It cannot demonstrate signatures, authorization by a real wallet or independent custody. No contract or application code changes.

## What to check

The reader checks the complete fictional response set before selecting one name locally. The comparison uses the same sequence of charges, two names with 100 and 200 staked, and three successive holders of the first name. The table labels refer to the **example** heights. Anvil has its own block numbers, parties, bodies and post identifiers. The comparison does not equate transactions, networks, identity, media, full histories or block roots.

| Example height | Period | Credit | Stake | Direct so far | Staking so far | Pending within credit |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 11 | 1 | 51,900 | 100 | 1,600 | 5,400 | 5,400 |
| 12 | 2 | 51,900 | 100 | 1,600 | 5,400 | 5,400 |
| 15 | 2 | 45,900 | 100 | 3,600 | 7,400 | 2,000 |
| 16 | 3 | 45,900 | 100 | 3,600 | 7,400 | 2,000 |
| 17 | 3 | 75,900 | 100 | 27,600 | 13,400 | 8,000 |

The historical sink and the two 6 billion test-unit registration quotes for four-letter names are disputed proposals. Each of the five selected actions checks the actual debit, payment event, staking pool and owner period. The fee for a reCAW of the first writer's post reaches the name in period two. The third owner later controls that account. The second owner's personal 17,000 stays outside the transfer. Pending rewards come from total earned minus the candidate's realized storage mapping at slot 4. The test checks backing at each of the five points.

After those comparisons a separate withdrawal attempt exceeds credit by **one base unit**. It must fail. The last holder can withdraw 75,900, unstake 100 and then withdraw that 100. Earnings history remains visible but cannot be withdrawn again. Six stale owner or target requests and a wrong fee must also fail.

Require a clean exit, the hold notice, every row, five selected actions, two transfers, six stale checks, the two amount refusals and the final withdrawal of 76,000 total. A failed command or missing output is incomplete. A complete run is one operator's local cross-check. All 14 decisions remain open.
