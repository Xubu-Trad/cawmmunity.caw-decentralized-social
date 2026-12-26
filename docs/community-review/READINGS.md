# What people tested, what they challenged and what remains open

**26 December 2026 UTC.** [22 public records](readings.json) refer to different revisions. They connect [the 14 questions](round.json) to concrete examples without changing the candidate. This is a selected record of the discussion. It cannot establish identities, independence or consent. **All trial and permanent decisions are open.** A passing test does not give the person who ran it a deciding vote.

## Findings a decision needs to address

| Question | Evidence and objection | Still needed |
| --- | --- | --- |
| 01–03 · Issuance | [WD-27’s reading](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109) accepts a substitute for rehearsal. The manuscript says zero. A transfer to another address, a zero credit and a supply reduction have different effects. | [Keep the original token blocked](C001.md). Show exact destination, supply, authority, tiers, uniqueness and any length or reuse rule before asking for assent. |
| 04–08 · Who pays whom? | [A late stake collected most of the pool](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/108). [Delaying a payout](TIMING.md) moved the opportunity. After discussing a hold, WD-27 [preferred refusal or a refund](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109#issuecomment-7914450058), then specified [return both shares and leave no action](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109#issuecomment-8079178753). | Keep the earlier objection visible. Compare original poster with current holder, eligibility by name or holder and direct versus appendix splits. A refund must specify [gas and nonce outcomes](EMPTY.md). |
| 08 · Division | [With the same three names and same charges](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/3877b7d4a70962a50f4015aa79b3bbe9065389f2/release/sepolia/replay/block-range/logbook/CARRY-ORDER.md), changing first stake order changed the final indivisible units. Nobody lost an unallocated balance in the bounded examples. | Compare remainder rules through removal, payout, entry and transfer. Decide whether equal eligible sets must end with the same totals. The recovery reader tests cannot settle this. |
| 09 · Length | [One reading](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109) preserves original bytes and accepts the 420 limit. A count of Unicode scalar values and a count of visible characters can differ. | Agree the unit, handling of combining characters, line endings and signed references, including the boundary and first excess. |
| 10–11 · What transfers? | [A local handoff](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/108) carried 74,200 trial units. [WD-27 questions mandatory recipient consent](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/109). [ahdmesh checked attribution](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/111#issuecomment-8081566874) on 24 Chromium screens and two open reviews at 26078d81. Later Japanese wording received a reading. | Resolve whether transfer needs acceptance and whether old reactions pay the writer or the new owner. Inherited message access, peer consent and what an earlier holder can retain are separate questions. Private messaging remains off. |
| 12 · Record availability | The [two holders](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-8080408419) reopened practice files. [ahdmesh clarified the count](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7913411953) as 12 rows and 17 receipts. [The older root](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/84a35aaacc7d0e50ff22c16487f0ca3360cff95f/release/sepolia/replay/corroborate/origin/HELD-CONTINUITY.md) supplies a historical comparison only. | Seek an independent source and witness. Retain outside pins before cutoff. Compare the complete book and selected history after restart with no builder or fallback. Record missing references and media separately from missing required receipts. |
| 13 · Delivery and migration | [A relay can return a hash without delivery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/113#issuecomment-7934378348). [ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/111#issuecomment-8081566874) asks for simpler payment disclosure. | Preserve the original, fee split, beneficiary, scope and expiry. Check actual settlement and gas, late delivery, expiry and cancellation. A voluntary migration needs old-reader continuity, replay boundaries and an exit without special keys. |
| 14 · Decision authority | [The discussion](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/104) asks who participates, how to object and how to appeal. No builder, maintainer, relay, archive, reviewer or host has a protocol release privilege. | Agree on the process first. Seek separate review of each exact revision. Preserve minority positions and any withheld tests. Make the local trial and irreversible use two explicit decisions. |

## Verify the public record

Run locally with Node 24 in this directory. The verifier rechecks the pinned source bytes and candidate. Preserve a copy of the count and digest through a channel independent of any later edition. A publisher who controls both copies can replace both. Links identify sources, never commands.

~~~sh
node --test readings.test.mjs
node readings.mjs --prior 22 c926ea6663e363c5cc615f4287b1f420f4bf2380781ab1f23c703ce3f9de3d9a
node readings.mjs --urls
~~~

The first check of the record on December 26 included a second read of all 22 GitHub issue and comment bodies. The in-memory JavaScript checks compared each public URL, handle, creation time and text hash. The three test groups included 20 expected refusals. The [aggregate](readings.checked.json) records the scope. The verifier alone does not visit GitHub, so **bodiesCompared** is zero without files.

To confirm the text yourself, save the public REST JSON objects from the printed URLs in that order as 001.json, 002.json and so on in a private directory. Each record needs html_url, user.login, created_at and body. Exclude cookies, credentials and unrelated metadata. Use a local export or an ordinary public GET. Line endings become LF before hashing. Do not edit white space, including the final newline.

~~~bash
node readings.mjs --prior 22 c926ea6663e363c5cc615f4287b1f420f4bf2380781ab1f23c703ce3f9de3d9a --records "$DIR"/[0-9][0-9][0-9].json
~~~

If a comment changes or disappears, preserve the earlier digest and record the discrepancy. Never silently replace a reading. The links between entries reflect changes in a participant’s account of a test or preference. They do not retract another person's position. [Formal review](README.md#a-proposed-public-decision-procedure) remains separate. No reply is treated as acceptance.
