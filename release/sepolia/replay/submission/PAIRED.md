# A refused post, a second service and two partial records

**Local receipt rehearsal.** A service refuses the request or goes silent. On restart a different service returns an identifier. Neither response can tell you what posted, what got charged or which payer won. Keep the original review and check the receipts even after expiry. Never assume a failure gives permission to send again.

In this example one holder has the successful receipt. A second holder has a later revert that still charged gas. The post cost **5,000 trial CAW** once. The gas bills were **189,276,748,689,825** and **66,078,244,502,775** test wei. Together that is **255,354,993,192,600** test wei. Neither file by itself accounts for both charges. In the alternate ordering the gas payer originally reviewed is the one whose transaction reverted.

| Earlier reviewed effect | Local result after both receipts |
| --- | --- |
| Post from name 1 | One additional post and one action counter consumed. Credit goes from 100,000 to 95,000 trial CAW. |
| Stake under name 2 | Credited 1,666,666,666,666,666,666,666 base units. The holder also controls the posting name. |
| Stake under name 3 | Credited 3,333,333,333,333,333,333,333 base units. |
| Remainder | One base unit. This old trial excludes the name. Whether a holder should also be excluded is [open](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/108). |
| Gas | Two distinct payers can both incur costs. A replacement service doing a status lookup cannot assume authority over another payer. |

The complete [reader](paired-reviews.mjs) displays the action, scope, local application, wallet type, exact text, reviewed payer, eligibility period, counter, expiry, gas caps, recipients, before and after holdings, nonce changes and each receipt's gas. The [page](paired-page.mjs) uses the existing offline visual style. It contains no scripts, requests, wallet controls or links to providers.

## Repeat the interruption

Use Node 24 in this directory. No package installation, network or credentials. Use a new private directory. The following commands create two **invented holder views from the published local measurements**. The second argument after the case chooses the reviewed envelope. The last argument chooses the held receipt position. Use `none` for a lost receipt.

~~~bash
set -euo pipefail
umask 077
d="$(mktemp -d)"
node paired-reviews.mjs sample race/alternate 0 first refusal 0 > "$d/a" 2> "$d/a.check"
node paired-reviews.mjs sample race/alternate 0 other refusal 1 > "$d/b" 2> "$d/b.check"
cat "$d/a.check" "$d/b.check"
~~~

The output on standard error for each successful sample is a small JSON object. Both reviews and times must agree. Record the original **review** independently. Save each **held** value separately from the corresponding file, with its provenance. For this exercise only, fill in the printed values. Use the supplied **now** in seconds. Never use real names or other transaction inputs.

~~~bash
args=("$REVIEW" "$NOW" "$d/a" "$A_HELD" "$d/b" "$B_HELD")
node paired-reviews.mjs check "${args[@]}"
node paired-reviews.mjs page "${args[@]}" > "$d/offline.html"
node --test paired-reviews.test.mjs handoff.test.mjs resume-policy.test.mjs inclusion.test.mjs pipe-review.test.mjs retry-guard.test.mjs
~~~

Reverse the two file and digest pairs. The combined effect must stay the same. Supply only the second pair twice. The later bill remains visible and the earlier balance stays unknown. Then compare one position from `race/relay` with the opposite order above, keeping the same reviewed payer. The reader must report **CONFLICT** and withhold the combined balance. Each input may be valid by itself.

* Exit 0 for a complete local reading or a successful sample generation. No inference about public inclusion.
* Exit 3 for a gap or a conflict. Preserve the reason, both source records and their original clocks.
* Exit 2 for unreadable, modified or inconsistent inputs, including a different payer's review, an earlier check time or noncanonical JSON.

## How the two receipts are used

Each input is checked separately against the independently retained head and exact reviewed envelope. A service observation never supplies a ledger effect. The reader restricts the possible histories to those containing **every** distinct measurement at its original position. It can apply only the contiguous measured prefix in ledger order. The comparison never overwrites either record. A holder who lost their separate digest cannot reconstruct its provenance by hashing the new file. Identical copies are labelled and add no evidence.

**26 December 2026 UTC.** The in-memory JavaScript runner passed 25 tests in the six files above. The five added groups cover refusal, timeout, silence and unavailability, both winning payer orders, both selected payers, repeated observations, missing costs, inconsistent results, clock and file changes and the portable command arguments. The 14 older ordinary, contract and delegated cases yielded six successful posts and eight reversions at the recorded times. All 14 reverted at the exclusive deadline. The two readings of an individual case cannot be combined as if they happened on one history. See [wallet policy](POLICY-WINDOW.md) and the [unresolved historical gas disagreement](METERING.md).

The new checks used in-memory files and command inputs. Native process, fresh engine, separate operator and browser runs of this change remain open. This comparison reads four fixed [measurement files](inclusion-rows.mjs), never an arbitrary carrier response. It cannot establish independent custody, public finality, wallet compatibility outside those inputs or the holder's current authority. Signing and submission remain disabled.
