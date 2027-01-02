# What counts as 420?

**Row 09 · C-004 · open · 2 January 2027 UTC · Priority 1 independent recovery remains on hold / not yet independently witnessed.**

Two people can type the same visible word and authorize different bytes. The question is how to count a post **and** how to return the exact original after a transfer. A reader should never silently fix up a recovered post to make it pass a newer rule.

[Line 32](../../sources/primary/manifesto-pinned.md#L32) sets 420 for public and person-to-person messages. [Line 138](../../sources/primary/manifesto-pinned.md#L138) retains a placeholder. [Lines 145–150](../../sources/primary/manifesto-pinned.md#L145-L150) discuss frontend URL handling. They do not define a counting unit, an exact link weight or a trusted URL service. [Recovered R2](../../sources/primary/r2-message.txt) provides no counting algorithm. Keep this choice with [the public review round](README.md), including any objections. The maximum for a username is a separate question.

## One story in two languages

A short post can fit in one language and take several posts in another. This concern matters even when both interfaces implement the same counter. No private text, post IDs or contributor details were used.

The [sixth local test](character-review.test.mjs) uses two fictional tellings of a library by a river. It joins six lines with five LF separators, with no normalization. Run `node --test character-review.test.mjs` in this directory on Node 24.

| Fixture | UTF-8 bytes | Unicode scalars | Visible clusters by ICU | Trial scalar rule | If limited to 420 bytes |
| --- | ---: | ---: | ---: | --- | --- |
| Japanese | 701 | 237 | 237 | Fits | Too large |
| English | 865 | 865 | 865 | Too long | Too large |

The English rendering would need at least three separately submitted posts under the trial scalar cap. One possible split gives 306, 275 and 284 scalars, counting the original line breaks exactly once. These lengths apply to this example alone. A byte-only rule would also exclude the Japanese original.

In the disposable model, one Japanese post was followed by a transfer and two reactions. On reopening, the original writer and new controller were distinct. Comparing the rendering to the earlier bytes required a fresh review. All three alternative histories were rejected against the earlier retained digest. No translator was invoked by this test. The six local checks passed under Node 24.22.3.

**Open choice.** Keep translated text in the reader and recover the submitted bytes. A longer display should never silently split, post, charge, change the writer or replace the authorized message. If someone wants to publish a translation as their own thread, should the composer preview the parts, attribution and full cost before any separate action? Also consider how a reader can correct a translation without endorsing it as the author's words. The example decides none of the 420 counting, fee or reply rules.

## Compare the readings

[Run the comparison](compare-characters.mjs) with Node 24 and ICU. Use a clean checkout of this review branch. The first two commands require no other checkout and make no network requests. The third reads two existing **data files** from a second, local checkout at `ccc6b3a9ab22f005f76d92edc02355ea64442a4b`. Do not run any code from the data directory.

~~~sh
cd docs/community-review
node --test character-review.test.mjs
node compare-characters.mjs
node compare-characters.mjs --evidence "$OTHER_CHECKOUT"
~~~

Use a Linux filesystem with exact LF bytes for that last command. A missing or changed file is an incomplete run. The output reports Node, ICU and Unicode versions. Please report them alongside the first count that differs. No account, wallet or sample from a private conversation is needed.

The [42 examples](character-review.mjs) compare raw UTF-8 bytes, JavaScript UTF-16 units, Unicode scalar values and extended grapheme clusters. The last are an approximation of the characters a reader perceives. Boundaries can change with Unicode data. The comparison uses [Unicode text segmentation](https://www.unicode.org/reports/tr29/), [normalization](https://www.unicode.org/reports/tr15/) only to detect differences, and [strict UTF-8](https://www.rfc-editor.org/rfc/rfc3629). It preserves leading U+FEFF, direction controls, line endings, whitespace, embedded zeroes and complete URLs. A lone surrogate or malformed UTF-8 is rejected before any replacement. The 8,192-byte review bound limits this tool, not the proposed rule.

| Exact synthetic input | UTF-8 bytes | UTF-16 units | Scalars | Clusters | Scalar trial |
| --- | ---: | ---: | ---: | ---: | --- |
| 420 Japanese 烏 | 1,260 | 420 | 420 | 420 | Accept |
| 420 Persian ک | 840 | 420 | 420 | 420 | Accept |
| 420 precomposed é | 840 | 420 | 420 | 420 | Accept |
| 420 e plus combining acute pairs | 1,260 | 840 | 840 | 420 | Reject |
| 420 Japanese flags | 3,360 | 1,680 | 840 | 420 | Reject |
| 420 scientist emoji sequences | 4,620 | 2,100 | 1,260 | 420 | Reject |
| One e followed by 1,000 accents | 2,001 | 1,001 | 1,001 | 1 | Reject |

The provisional 1–420 scalar trial accepts 26 examples. A 420 raw-byte cap excludes 16 of those and a UTF-16 cap excludes six. Counting clusters alone admits eight additional examples. Adding a 1,680-byte ceiling to that cluster rule admits only four additional examples. These are deliberately chosen boundaries, not estimates of real-world usage.

**Gilgamesh comparison.** In the [composer](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/components/PostForm.tsx#L95-L120), UTF-8 bytes inform the [space left after URL and media adjustments](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/components/PostForm.tsx#L2658-L2676). Its [action builder](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/api/actions.ts#L699-L708) [compresses text](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/services/FrontEnd/src/api/actions.ts#L612-L616) before authorization. The [action field](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/solidity/contracts/CawActions.sol#L94) is bytes and [the contract](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/solidity/contracts/CawActions.sol#L1297-L1300) rejects a field longer than 420 bytes. The raw-byte comparison here does **not** predict the compressed size. No codec or deployment claim follows. A compatible idea is to show the exact outgoing payload before approval. Automatically splitting, shortening or compressing a message can change its costs, dependencies or recoverability. No such transformation is adopted.

## What actually came back?

* [The synthetic social model](../../public/model.mjs#L65-L84) adds a blank-text test. A space and 210 CRLF pairs meet the trial length rule but fail that test. Of 42 examples, 24 completed a post, transfer, like and reCAW. Eighteen stopped without a changed starting state. The old controller was refused after each of the 24 transfers. [The replay](character-history.mjs) rebuilt all 96 accepted events from canonical exports. The retained digest also detected substitution of another internally consistent book. A digest supplied with a replacement book cannot establish which book is original.
* In each run `device-mist` wrote the text as `mist`. The initial 5,000 went to the other seeded stakers. `device-heir` then held `mist`. After the transfer `ash` paid 2,000 for a like and 4,000 for a reCAW. Under this **demo** schedule, `mist` received direct credits of 1,600 and 2,000 plus pool shares of 100 and 500. The final balance was 99,200 from a starting 100,000. Distinguish the account receiving a credit, the controller at that time and the original writer. The seed already contains three names. This is not registration, a real transaction or an approved fee schedule.
* The optional historical check reads the [22 vectors](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/ccc6b3a9ab22f005f76d92edc02355ea64442a4b/experiments/c007-utf8/fixtures/utf8_vectors.json) and [saved execution results](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/ccc6b3a9ab22f005f76d92edc02355ea64442a4b/evidence/c007-utf8-runtime-20261108/results.json). It decoded 15 recorded event payloads from 31 cases, compared each exact length and padding and found an unchanged recorded state in all 16 rejected cases. Nine intent digests were recalculated. Two changed payloads include a change of Unicode form. Eleven deliberately damaged copies failed. The [original synthetic execution and its limits](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/ccc6b3a9ab22f005f76d92edc02355ea64442a4b/docs/C007_UTF8_RUNTIME_REVIEW_20261108.md) are distinct from this readback. The earlier signer result is a fixture, not a new signature check.
* The five new test groups ran in a JavaScript isolate with byte, hash, file and assertion adapters, using the actual demo modules. The retained reports were read separately. Native Node, an independent machine and a new EVM run are still needed. This does not demonstrate a funded recovery, public signing, community agreement or release readiness.

## Decision requested

For [issue 8](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/8), choose a unit and a separate resource bound. Should the blank rule exclude only empty text, visible whitespace, controls or something else? What should a reader show for an earlier valid post that a new writer would refuse? If you propose transformation, specify exactly when it becomes visible and how a second client reconstructs the original without a first-party service. Include the input label, measured counts and a counterexample. Keep objections on the record.
