# Adding themes within the site size limit

30 December 2026 · Build option for both websites · [Results](gallery-budget.json)

**The published sites keep their eight local Roseglass and Northlight covers.** The new option is available to whoever builds the websites. Readers do not need to change anything. [Reading 17.4.9](READING-1749.md) remains the live release at the time of this check. The [funded archive exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stays on hold. An art source outage in a local website test cannot establish independent account recovery.

## What the size check found

The old loader could verify an entire optional collection. The final builder still expected exactly 837 embedded pictures, so it rejected that arrangement. The builder now checks all 829 original illustrations plus 96 unique additions across **both** delivery routes. It rejects missing originals, repeated names or contents, and any fallback that itself needs a network request.

For each selected collection the builder can move four WebPs out of the site package. The other 44 pictures in each collection already load on demand. The preview pairs used exactly the same input, label and date. The limit remains **strictly below 33,554,432 bytes per site**.

| Covers fetched on demand | Embedded / fetched | Guide bytes | Journal bytes | Spare on Journal | Saved on each |
| --- | ---: | ---: | ---: | ---: | ---: |
| None | 837 / 88 | 33,156,645 | 33,273,653 | 280,779 | 0 |
| Roseglass | 833 / 92 | 32,027,527 | 32,144,535 | 1,409,897 | 1,129,118 |
| Northlight | 833 / 92 | 32,073,841 | 32,190,849 | 1,363,583 | 1,082,804 |
| Both | 829 / 96 | 30,941,327 | 31,058,335 | 2,496,097 | 2,215,318 |

The shipping label is longer than the preview label. The [actual release](reading-1749.json) has 397,763 bytes left on the guide and 280,759 on the Journal. The optional builds include a fallback explanation for all 29 language choices. Its 3,396 bytes are already counted. Translations remain preliminary.

## How to use it

Leave the default intact while there is room. For another collection, prefer making its new covers optional first. Review every source still, choose distinct filenames, update the approved collection list, artwork index, local fallback mapping and language text. Pin the reviewed Git revision containing the files before building. Keep expected counts explicit in the checks and rerun the comparison with the additional combinations. Neither the catalogue nor the provider cache has unlimited capacity.

The browser requests a same-site image. The server can read only fixed paths at the [pinned art revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/e521fe9a22750001f359a1c741353b3cbe9668b7/sites/common-room/first-light/gallery). It does not forward a visitor’s headers, identity, post, cookie or chosen URL. Hosting and upstream operators may observe file requests and timing. A cache miss can delay display or reveal a collection request. A pin checks the bytes against the reviewed source. It cannot guarantee availability or authenticate the publisher by itself.

The server verifies the expected size and SHA-256 before serving the original image. When no valid copy is reachable, an optional collection uses a local Moonlit Vale picture matched to the page. Other collections keep their embedded covers. A substitute is served with `Cache-Control: no-store`. The settings stay in place. For a separately held copy of all 96 pictures, follow the [offline restoration steps](ART-AND-QUOTES.md#reproduce-or-mirror-the-pictures).

## Reproduce on a clean checkout

Use Node 24 and the [verified 17.3 website inputs](../inputs/README.md). Work in this directory. Set `CAW_BEFORE` to the absolute base pair path and `OUT` to a new absolute directory path. Configure Playwright with `CAW_PLAYWRIGHT` and `CAW_BROWSER` if needed. Do not supply account sessions or any hosting credentials.

~~~sh
set -eu
mkdir "$OUT"
node build.mjs "$CAW_BEFORE" "$OUT/default" preview 2026-12-30
node build.mjs "$CAW_BEFORE" "$OUT/roseglass" preview 2026-12-30 --on-demand=roseglass
node build.mjs "$CAW_BEFORE" "$OUT/northlight" preview 2026-12-30 --on-demand=northlight
node build.mjs "$CAW_BEFORE" "$OUT/both" preview 2026-12-30 --on-demand=roseglass,northlight
node gallery-budget.mjs "$OUT/default" "$OUT/roseglass" "$OUT/northlight" "$OUT/both"
for plan in default roseglass northlight both
do
  export CAW_TECH="$OUT/$plan/cawmmunity.tech"
  node --test --test-concurrency=1 --test-timeout=90000 *.test.mjs
  node journey.mjs local "$OUT/$plan" "$OUT/$plan-read" chromium gallery
  node journey.mjs local "$OUT/$plan" "$OUT/$plan-down" chromium gallery-outage
done
node journey.mjs local "$OUT/both" "$OUT/languages" chromium
~~~

The budget command checks the local files, server bundle hashes and sizes, placement, release label, revision and Journal API across the four complete builds. It catches accidental drift between trusted checkouts. Keep the original source and manifests under separate review. To check the default against the previous release, rebuild without flags using the [published revision and date](READING-1749.md#reproduce) and compare the two project folders recursively. The separate local transport report has a run timestamp.

## What passed

- Node 24.22.3 passed the same 91 checks in each arrangement with zero skips. The tests cover all 96 generated image responses per site, altered cache entries, damaged and oversized downloads, redirects, unavailable sources and unexpected paths. Four additional invalid inputs were rejected. See the [record](gallery-budget.json).
- A separate read of the eight original WebPs at the pinned source matched all 1,803,656 bytes in aggregate. The size difference in the table includes the embedding format and metadata. No resizing, re-encoding of pixels or quality reduction was applied.
- Microsoft Edge ran 32 local gallery visits with the source available and 32 with the source disconnected. Each arrangement covered both sites at 390 and 1440 pixels in English, 820 in Japanese and 360 in Persian. To compare screens, open `library-tech-390-en-roseglass.png` or `library-codes-390-en-northlight.png` in the `default-down`, `both-read` and `both-down` output folders. The outage switch runs only on a local copy. The gallery visits made zero writes. Additional tests loaded each fallback explanation on both sites and exercised two fictional profiles in isolated sessions.
- A fresh default build with the release label matched all 992 guide files, 998 Journal files and the paired build manifest byte for byte. Only the timestamp in the separate local transport report changed.

These are local website checks. Browser sizes are emulated. The optional arrangement has no production usage data or physical Safari result. No user record, authentication path, database, wallet or protocol rule changes here.
