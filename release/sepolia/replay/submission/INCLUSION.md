# Did the post land?

Lost the response before knowing which outcome occurred? [Start with the exact transaction and change status service](HANDOFF.md).

The receipt that proves the post changed the local book may still leave a second payer waiting. The [offline review](inclusion-view.mjs) deliberately has two answers. It shows the post as soon as the ordered evidence supports it. The total gas bill stays unknown until every expected receipt in that trial has arrived.

[Reader](inclusion.mjs) · [Four pinned inputs and an independent arithmetic check](inclusion-rows.mjs) · [Tests](inclusion.test.mjs) · [Carrier delivery](CARRIER.md) · [Two execution engines](WALLET-DELIVERY.md)

## Try it without a wallet

Use Node 24 in this directory. The examples need no service or credentials. Use a new temporary directory for the pages.

~~~bash
set -euo pipefail
umask 077
review=$(mktemp -d)
unshare -rn node --test retry-guard.test.mjs inclusion.test.mjs
unshare -rn node inclusion-view.mjs list
unshare -rn node inclusion-view.mjs race/alternate > "$review/other-first.html"
unshare -rn node inclusion-view.mjs race/relay > "$review/first.html"
unshare -rn node inclusion-view.mjs wallet/22/original > "$review/delegated.html"
unshare -rn node inclusion-view.mjs wallet/22/deadline > "$review/late.html"
~~~

Open the HTML locally. Each page includes the post, charged name and authorization period, action counter, time window, exact allocation, remainder, each recipient's contemporary holder, network payer, maximum cost, charged cost and resulting book. Expand the payer and record sections for the digests and balances. These pages use no scripts, forms, remote assets or wallet connections. Unknown fields stay visible. The wallet fixture does not provide every native opening in these four files.

## A concrete failure

The two payer orders use the same call and two different envelopes. One address controls both the charged name and the first recipient name. The trial rules allow that. Both recipients and the remaining atom are shown separately. No agreement about economic policy follows from the example.

| Observed records in the two-payer example | Post | First payer to land | Later payer | Combined cost |
| --- | --- | --- | --- | --- |
| Hash, silence or timeout | Unknown | Unknown | Unknown | Unknown |
| Position 1 only | Unknown | Unknown | 66,078,244,502,775 wei | Unknown |
| Position 0 only | Posted | 189,276,748,689,825 wei | Unknown | Unknown |
| Both, in either observation order | Posted once | 166,077 gas | 57,979 gas | 255,354,993,192,600 wei |

Carrying identical bytes again produces no second receipt in [the measured duplicate test](CARRIER.md). A different payer can spend real execution effort to repeat an already consumed action. The quantities above are local test units. There was no real payment.

## Restart and failure boundaries

- Fix the scenario independently of the carrier. The case identifier and original inputs bind the review. Keep the latest record digest apart from the saved event list. Reopening compares the complete ordered list against that digest. A stale pair of *both* files is undetectable without an external current reference. The caller must retain the pin and supply its own clock and durable storage.
- A response from either transport can only describe availability. It cannot provide a receipt. Even a matching hash at the deadline leaves outcome and cost unknown. No branch can submit, sign or approve a retry.
- Reconcile only against a matching row from a pinned local measurement. Changing the clock scenario or substituting a plausible hash from a different payer is refused. Count repeated observations once. Amounts are decimal integers. Verify the stake split, counter, payer cap and entire resulting ledger. A late observation of an earlier settlement remains a settlement.
- The 56 single-payer views use the existing [wallet exercise](WALLET-DELIVERY.md). They cover external, contract and delegated owners. Twelve settled and 44 reverted across the four clocks. All 28 at or beyond the exclusive deadline reverted and still incurred test gas. The clock variants carry the same prior request. They are mutually exclusive local executions.
- The two other views follow the recorded [two-payer comparison](outage.json). The measurements are local controls from one operator. They do not authenticate public inclusion, current authority, canonical ordering, counterparty independence or a public gas quote. The 36,800 versus 46,000 gas disagreement at wallet setup remains open. No wallet is certified.

## Current evidence

In-memory JavaScript checks ran the four groups against the pinned files. They exercised five initial service responses across 56 cases, two race orders with both arrival orders, 33 rejection checks and static rendering of every case. The in-memory run supplies local byte, hashing and assertion adapters. It reuses the published engine outputs. The Node CLI, real restart, browser layout and a new independent engine run for this addition remain unverified. Report the case, revision, runtime and first mismatch. Never send a wallet file, credentials or a signature.
