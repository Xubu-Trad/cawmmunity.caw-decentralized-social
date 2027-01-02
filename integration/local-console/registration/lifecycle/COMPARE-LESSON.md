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
node --test lifecycle/local-receipt.test.mjs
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

## If the transaction receipt is missing

[The R-01 and S-01 review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/137#issuecomment-8301317039) reported two failures at `8cb394d71f`. An initial traced run and the first of three fresh untraced runs returned no receipt on the first lookup. Two subsequent runs finished. Preserve both failures. That sample cannot establish a failure rate or the exact cause.

Only this disposable lesson uses [the bounded reader](local-receipt.mjs). It sends each action once. It repeats only the receipt lookup for that same hash, only on a null reply. It stops at 40 reads or five seconds, whichever comes first, with 50 ms between attempts. A stalled lookup also has a deadline. A transport failure, malformed answer, failed status, wrong hash or unexpected sender stops the example. No retry through another provider. No sender, hash, account or endpoint is needed in a report.

**Priority 1 independent recovery is on hold.** [The second review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/137#issuecomment-8302357243) closed the original lookup issue in its tested scope. The five seconds apply to the entire wait. With instant empty responses the 39 pauses add up to about 1.95 seconds. The original delay is still unknown. Expiry ends local waiting and discards a late response. It cannot undo an action or cancel a request already in the provider. Do not submit the action again. The example shuts down its local provider and node on exit.

If you see **INCOMPLETE**, keep the first result private. A missing receipt cannot tell you whether the local action happened. Stop that disposable run. Do not replay a transaction. Check the local tool versions, isolation and that Anvil starts, then use a fresh example if you wish. No one needs to identify themselves or send a log.

### 2 January 2027 UTC · Local evidence

**Priority 1 independent recovery remains on hold.** A single operator ran the six [scripted checks](local-receipt.test.mjs), including two delayed null replies, a permanent absence and a stalled read. Three fixed, fresh Linux loopback runs then each passed both preceding checks and the complete comparison. Captured output matched across those three runs. The delayed branch is exercised deterministically by the tests. No claim is made about whether it was needed in the three ordinary runs.

The six stale requests, wrong fee and one-unit excess are simulated calls. They are not eight mined reverts. The five snapshots, payment splits, two changes of holder and withdrawals remain subject to the same assertions. R-01 separately reported 135 fictional field comparisons with no differences. This does not authenticate live users or supersede the original failed runs. No contract or release rule changed.
