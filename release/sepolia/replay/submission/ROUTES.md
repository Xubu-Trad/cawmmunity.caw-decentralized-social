# What happens if a relay disappears?

**Local exercise only.** This uses one already published test post, the two existing signed envelopes from ahdmesh's Issue 7 E-01 competition and a disposable Geth state. No signer, RPC, wallet, server, new transaction signature or public funds are used. Neither route has an exclusive credential. The public network, mempool, relay economy and authenticated receipt inclusion remain untested by this exercise.

[If the original payer stays the same](CARRIER.md), compare two independent transport programs carrying identical bytes and a lost answer. All tests used one operator.

## Read the charge before choosing

The action is the post `Independent E01-04-relay` from ID 1 at epoch 0 and action nonce 0. See [the two disclosures](outage.json) for the full fixture addresses, input hash, stake distribution commitment, target, time window, balances and native gas payers. 10¹⁸ base units equal one synthetic CAW in this particular three-name probe.

| Item | Before | After exactly one settlement |
| --- | ---: | ---: |
| ID 1 credit | 100,000,000,000,000,000,000,000 | 95,000,000,000,000,000,000,000 |
| ID 2 credit | 10 | 1,666,666,666,666,666,666,676 |
| ID 3 credit | 10 | 3,333,333,333,333,333,333,343 |
| Stake by ID | 0 / 1 / 2 | 0 / 1 / 2 |
| Rounding left in the pool | 0 | 1 |
| ID 1 application nonce | 0 | 1 |
| Post count | 0 | 1 |

The debit is exactly **5,000 test CAW**. ID 2 and ID 1 share a holder. The two recipients receive 1,666,666,666,666,666,666,666 and 3,333,333,333,333,333,333,333 base units. Charging by ID, excluding the entire holder, handling dust and choosing who pays gas are all open policy questions. These values characterize the existing external fixture only.

We rebuilt the shared eleven-transaction prefix twice and put **each** of the original competing envelopes first. In both orders the winner paid 189,276,748,689,825 simulated native wei (166,077 gas). The other payer spent 66,078,244,502,775 wei (57,979 gas) on an application revert. The latter moved no test tokens and consumed no application nonce. Each submitter consumed one native transaction nonce. Their maximums were each 30,000,000,000,000,000 wei. The second submission is an intentional competition control and is disabled in the ordinary failure drill.

## Reproduce

Follow the [setup instructions](README.md#reproduce-in-a-clean-checkout) to build `"$tmp/check"`. Use the original digest-checked relay zip and make the following calls with networking disabled. No reviewer script runs. The route quote performs a local dry execution and prints one disclosure. The returned digest is a review checksum only. Changing the submitter requires a different review even for identical post bytes.

~~~bash
unshare -rn -- "$tmp/check" --fixture-route "$RELAY" relay quote
unshare -rn -- "$tmp/check" --fixture-route "$RELAY" alternate quote
# Inspect the chosen disclosure and set TAG to its Approval field.
unshare -rn -- "$tmp/check" --fixture-route "$RELAY" alternate run "$TAG"
unshare -rn -- "$tmp/check" --fixture-route "$RELAY" alternate compete "$TAG"
unshare -rn -- "$tmp/check" --outage "$RELAY" > "$tmp/outage.json"
cmp "$p/outage.json" "$tmp/outage.json"
~~~

The [route reader](routes.go) reconstructs test balances before predicting either charge. It checks the exact post, nonce, epoch, gas payer, owner addresses, credit and event amounts and verifies the same outcome on execution. The stored forecast is never used as evidence of delivery. The two quote digests were each refused on the other path with exit 2 and zero output. Two complete rehearsals gave the same [result](outage.json).

## Six separate worker and restart checks

| What the first process did | Alternate worker | New reader |
| --- | --- | --- |
| Exited before receiving a request | New review, then submit | Matched observation |
| Refused before receiving a request | New review, then submit | Matched observation |
| Exited after receiving the request | Blocked | Unknown |
| Stopped responding until timeout | Blocked | Unknown |
| Completed and exited without a reply | Blocked | Matched observation |
| Replied normally | Unnecessary | Matched observation |

[The controller](outage.go) actually starts separate worker processes. Before releasing the request it creates an exclusive record and syncs the file and directory. A worker that completes the test writes one observation on a second file descriptor. Another fresh process reopens the record and checks the local observation against independently recomputed effects. An absent observation stays unknown even if a dry replay would succeed. A changed recipient, wrong round and another attempt against a reserved record are rejected. Each case uses temporary private storage.

The failure workers and reader share the same operator and code. The second channel can be fabricated by a party with local write access. The test cannot prove when an observation was acquired. It models a restart after the record was created, not disk loss, adversarial deletion, real inclusion or a physical outage. An actual client must also require a verified canonical receipt, finalized state and transaction association. A past rejection cannot revoke a reusable signature. The [retained stake-restoration case](README.md#what-a-retry-cost) illustrates why.

## Read both transaction counts independently

[ahdmesh reproduced the six worker scenarios and both submission orders](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/7#issuecomment-7900398820) at `e21c6c6`. He could not verify either native transaction count from the published output. The new `Native` object in [each disclosure and result](outage.json) shows the envelope nonce, effective gas price in wei and the two native accounts before and after that transaction. The order is always relay, alternate, even when the alternate goes first. All native amounts and counters are decimal strings. This changes the quote digest. Generate a new quote.

| Submitted first | Opening counts | After the post | After the duplicate | Post nonce |
| --- | --- | --- | --- | --- |
| Relay | 4, 0 | 5, 0 | 5, 1 | 0 → 1 → 1 |
| Alternate | 4, 0 | 4, 1 | 5, 1 | 0 → 1 → 1 |

[An independent arithmetic reader](payers.mjs) uses the original zip, standard Python ZIP support and the project's locked ethers 6.16.0. It checks the fixed input digest, obtains the four starting balances, derives native senders and counters from the eleven signed setup transactions and the two original competing envelopes, and recomputes the two balances after each step. It uses the observed receipt price and gas by **position** for this one identical-payload, identical-price exercise. It does not reexecute the EVM or authenticate a public block. It compares these fields only. The separate Geth run above is still required.

From the checkout root, prepare the existing dependencies with the locked local console package. Reuse a verified installation when available. Once prepared, run the comparison offline with the original `RELAY` file.

~~~bash
npm ci --ignore-scripts --no-audit --no-fund --prefix integration/local-console
export NODE_PATH="$PWD/integration/local-console/node_modules"
cd release/sepolia/replay/submission
unshare -rn -- node payers.mjs "$RELAY" outage.json --controls > "$tmp/payers.json"
cmp "$tmp/payers.json" payers.json
~~~

[The recorded output](payers.json) includes 44 refusals. Eleven changes at each of four positions cover the envelope counter, price, either account, wrong payer, wrong post count, reversed ordering and missing data. For first positions the changed estimate and review digest are recomputed too. Both the earlier combined replay and its strict failure remain unchanged. This closes the missing output locally. Independent confirmation and the question of who pays after a duplicate remain open.
