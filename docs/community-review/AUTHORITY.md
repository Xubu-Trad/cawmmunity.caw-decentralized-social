# Can a permission come back when a name comes back?

[Community questions 10, 11 and 13](README.md) · [ahdmesh’s R-01 review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/15#issuecomment-6765821956) · [Source assumptions](../CRYPTO_MIGRATION_REVIEW.md) · [Mismatch tests](authority-review.test.mjs)

**Open for disagreement.** The original writer sells a name, someone pays for an old post and the name comes back. The old device label matches again. Can a permission saved before the first transfer be used now? The [public accounting demo](../../public/model.mjs) answers **no** for a post. This exercise separately asks how a conversation or a future account transition should behave. Nobody can use it to access a real account, decrypt anything or move funds.

## Reproduce

Use the repository root in a clean checkout of this review branch with Node 24. These commands read the local model and pinned material. Supply no wallet, messages, accounts or keys.

~~~bash
node --test --test-concurrency=1 docs/community-review/authority-review.test.mjs
node docs/community-review/compare-authority.mjs
~~~

The [comparison](compare-authority.mjs) first checks the original round and source digests. The output separates `observedDemo` from `hypothetical`. The locally repeated reference on each fork is a test control. An independent outside reference is still required for a real comparison. None of this awards an agreement, qualifies a chain or changes the original candidate.

## What the accounting demo did

The following figures use **one illustrative schedule**, in whole demo units. The machine output is in integer atoms. A fixed staking weight is never added to the balance. At each step the preview must match the ledger and all three balances plus residual must conserve the initial total. Rebuilding the exported events must reproduce the same view.

| Event | Holder of Mist after the event | Mist balance | Receipt detail |
| --- | --- | ---: | --- |
| Start | First device, period 0 | 100,000 | Three invented accounts |
| Mist writes | First device, period 0 | 95,000 | Fern receives 2,000 and Reed 3,000 |
| Fern likes | First device, period 0 | 96,700 | Mist receives 1,600 directly and 100 by weight. Reed receives 300 |
| Mist moves | Second device, period 1 | 96,700 | Same name, credit and weight. Its original writer stays recorded |
| Fern reCAWs | Second device, period 1 | 99,200 | Mist receives 2,000 directly and 500 by weight. Reed receives 1,500 |
| Mist returns | First device, period 2 | 99,200 | The first device’s old post authority still fails |
| Fern moves | First device, period 2 | 99,200 | The other side of the conversation has a new holder |

An old request with the **correct next counter** failed first on controller and later on ownership period, in both preview and execution. The demo also rejects the four invented operations to migrate, settle, whisper or unlock. No real signature check is involved. This is separate from the funded local trial, where the implementation and rounding rules can differ.

## Messages and the other person in the conversation

[Manifesto lines 40–41](../../sources/primary/manifesto-pinned.md#L40-L41) include DM access in account ownership. [Line 65](../../sources/primary/manifesto-pinned.md#L65) asks for free, trustless peer messaging. They leave the handoff and consent procedure unspecified.

The policy exercise contains **no message contents or keys**. It labels two people’s original choices about transferable history, both account names and ownership periods. It keeps the handshake separate from spending authority. A transfer of either name prevents reuse of that conversation session. A new device would still need a complete independently held history, fresh acceptance and a new check of both parties. The prior reader can keep copies forever. The hosted Journal and Whispers are **public**.

* If both parties explicitly agreed before writing, should the next holder inherit earlier history? The model can mark that case for examination. It grants no access.
* If either person declined or the record is missing, the proposed feature stays unavailable. Quietly giving a buyer only future messages would change the history promise. Decide whether to refuse that conversation at the start or explicitly amend the rule.
* A protocol test still needs independently operated storage, peer and recipient authentication, a genuine new device, missing records, an unavailable operator, a returning owner, future-key exclusion, free-delivery costs and external review. An old copy cannot be revoked by promising a wipe.

## The source must stop recognizing the old claim

ahdmesh’s review distinguished ownership, destination control, source consumption and finality. The [candidate comparison](authority-review.mjs) models **one new immutable generation on the same chain only**. It is a proposed ordering for review. No such operation has been added to the contracts or demo.

| Order | Proposed result | What still needs a decision |
| --- | --- | --- |
| Prepare, then transfer | Change holder, increment ownership period and cancel the reservation | Can the registry still establish rightful control? |
| Prepare, cancel, prepare again | New serial. Old instructions fail, even at the same destination | How does a legitimate person cancel once authority is uncertain? |
| Prepare, then withdraw | Remaining source credit goes to the withdrawal counter, and destination stays zero | Real pending earnings, pending unstakes, surplus and settlement ordering |
| Prepare, then settle | One modeled operation retires the entire old claim and assigns the same amount to the new generation | What actual immutable source operation can implement this? |
| Competing histories | Recompute one branch from an agreed source position. Stop on conflicting pins | Which finalized state and independently held starting point can be relied upon? |

At 96,700 units, copying the balance while leaving the original spendable would show 193,400. This arithmetic describes the danger of a snapshot-only proposal. No current migration contract was tested. In the model, credit at the source plus destination plus withdrawals must always equal 96,700. The destination and the source cannot both be active. The historical record stays available. The modeled serial, chain, generation, ownership, epoch, exact amount, state position, scope, destination and validity window all bind the comparison. Ticks 20–50 are inclusive test values, **not** a deadline proposal. Cancellation, transfer and withdrawal invalidate pending instructions. A failed destination check leaves the modeled source balance unchanged.

The model can compare outcomes only under declared assumptions. Removing any of application authority, registry authority, wallet control, destination control, base chain, finality or settled-funds evidence yields an unresolved result. No operator gets to declare those facts or restore access by overriding them. The exercise has no automatic fallback. An independently established pre-existing commitment, genuine source consumption, destination proof, settlement, verifier budgets and post-change account operation are **not implemented**. Neither a second signature label nor a visible address proves a rightful owner after a failure. No cross-chain or post-quantum protection is claimed.

## Evidence and next review

On 26 December five groups ran in a JavaScript adapter with 110 rejection assertions. A bounded exploration from the pre-transfer snapshot considered five choices at every reachable prefix of up to five steps. Of 160 attempted transitions, 45 applied and 115 were refused. Six settlement edges represent separate hypothetical histories. The tests cover both orderings, removed or changed fields, old authority after a round trip, one-sided consent, lost observations and conflicting replacement histories. Native and external runs remain open. This is a new exercise. It does not independently reproduce the reviewer’s original package.

Please bring counterexamples to [#15](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/15) or [#104](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/104). State which authority failed, the event order, the balance at each location and who could still exercise a right. Keep private data out of the report. [Recovered R2 lines 5–13](../../sources/primary/r2-message.txt#L5-L13) require shared contribution and agreement to release without privileged developers, proxies or multisigs. All 14 decisions remain open. Review of a test does not settle the rule.
