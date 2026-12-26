# When the first service goes quiet

[Reproduce the two-carrier wallet cases](WALLET-PIPES.md) · A separate cost and timing check covers 14 ordinary, contract and delegated attempts. The native exercise is pending.

A person who lost a response knows which request they reviewed. They cannot yet know when a block included it or which payer won. The [new reader](handoff.mjs) starts from that exact transaction. The [earlier reader](INCLUSION.md) studies one already selected outcome.

## Try it without a node

From this directory, with Node 24 and the four checked-in files pinned by [the arithmetic reader](inclusion-rows.mjs), run

```sh
node --test inclusion.test.mjs handoff.test.mjs
node handoff-view.mjs list
node handoff-view.mjs wallet/22 > first.html
node handoff-view.mjs wallet/23 > second.html
node handoff-view.mjs race-payer-2 > race.html
```

Open the local files offline. Each page starts with the full pre-response review. Compare the selected transaction and payer, network and contract, post, authority period, counter, scope, validity window, pool, recipients, amounts and gas ceiling. Then expand one outcome. Each is an alternative. Never add the costs of separate alternatives.

* Attempts 22 and 23 have the same post and call digest. At recorded times, 22 settled and 23 reverted. Transaction identities and network charges differ. Trying to credit 22 from 23's receipt stops.
* Two gas payers appear in the race. Changing the status service keeps the selected payer. A different spending request needs its own review. One selected request can revert while the post lands through the other payer. Both pay gas. Either measured order charges 255,354,993,192,600 local wei across both, with one trial post debit of 5,000 CAW.
* When only the later receipt arrives, the earlier state and combined cost stay unknown. The winning first receipt establishes the local post even if the other bill is missing. The other bill can still arrive. A repeated measurement never debits the account twice.
* An expired request can have landed earlier. The trial deadline is exclusive. No response, rejection, timeout, an unavailable service or the expected hash still leave inclusion unknown.

## Resume and limits

Use `review(transaction)` and `start(transaction)`. Save the returned record and keep its latest digest separately, including on a quiet restart. Pass the saved record, retained digest and current trial time to `inspect`. Pass the exact unchanged review to `query` for a first or replacement status lookup. `reopen` accepts only a position in the four pinned local inputs through the fixed cases. It intersects all matching outcomes with the retained observations. Inconsistent history stops. The transcript holds up to 24 events. Keep it local. It identifies the action. No secret, signed bytes or service response body is needed.

The digest detects a mismatch against a retained copy. It cannot detect a coordinated rollback of both copies or establish the integrity of the computer. The observed times and service replies are test inputs. These pages contain no script, network requests or wallet controls. A future live implementation still needs fresh authority and state checks, independent inclusion evidence and genuine replacement delivery. The earlier 36,800 versus 46,000 gas disagreement at setup remains open. Nothing here certifies a wallet, pays a relayer, authorizes a retry or activates a chain.

## Evidence and review

The [five test groups](handoff.test.mjs) ran in memory using byte, assertion and SHA-256 adapters against archived outputs. They exercised 56 wallet readings × five first-service outcomes. After local receipt comparison, 60 combinations settled and 220 reverted. These are repeated readings of 14 attempts at four times, **not 280 submissions**. Both race winners, either selected payer and either receipt order were exercised. All 16 static reviews rendered. There were 48 refusal checks, including changed recipients, authorities, expiry, payers, clocks and mixed histories. The earlier four groups with 33 refusal checks also passed in memory.

A clean Node run, a process restart with independent storage, browser layout and a new engine run remain for independent review. Report the revision, runtime, exact page ID, selected payer, first disagreeing amount and status, and anything skipped. Do not share credentials, wallet exports or signed material.
