# Reading 17.4.11 · First Light

30 December 2026 UTC · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/3bf40be350000eb558a641bb5a077d73455fe98d/sites/common-room/first-light) · [Measurements](reading-17411.json) · [Previous version](READING-17410.md)

Open [the guide](https://cawmmunity.codes/#changes) or [the Journal site](https://cawmmunity.tech/#changes). Under **Updates to this site**, open **How can I help privately?** with a tap or Enter. Press Space to close it. The warning about GitHub comments stays visible above the public links. The site no longer asks for device details there.

The panel uses native HTML. It asks for no role, name, contact, availability, wallet or evidence. Opening it makes no request and writes no web storage in the measured sessions. Ordinary page visits, a language download or following a link can still be visible to the respective hosts. A pseudonym cannot guarantee anonymity. The page gives no clearance to start a trial.

## What changed on the sites

| Site | Public version | Sites source | Previous version |
| --- | ---: | --- | ---: |
| Guide | 55 | `f5a224472fa66ee7ab5cc2291e9fca07929ed8c8` | 54 |
| Journal | 51 | `d58fda1128ffe288738fade56bde064142eda5b2` | 50 |

Both sites kept their public audience. Per site, the changed files were two HTML entry points, first-light.css, i18n.js and the rebuilt Worker. All 84 issued language files and 837 public WebPs per build kept their hashes. Both projects retained their hosting configuration. The Journal API, schema and migrations are unchanged.

The first local draft treated the four new labels as keys in already issued language packs. Three tests failed and that run stalled. The final loader excludes these keys from the old array and inserts their wording only after the pack passes its original checks. The 17 language checks then passed. All 95 tests passed on both complete runs, including the final revision. Translations are preliminary.

## Reproduce

Use a fresh directory for each output. From the linked source directory, supply the pinned Reading 17.3 input pair as `CAW_BEFORE`, an absolute path for `PAIR` and an independently installed Playwright with Chromium. The recorded checks used Node 24.22.3, Playwright and Edge 159.0.4402.78. Set `CAW_PLAYWRIGHT` or `CAW_BROWSER` to local paths if needed.

~~~sh
node build.mjs "$CAW_BEFORE" "$PAIR" 3bf40be350000eb558a641bb5a077d73455fe98d 2026-12-30
CAW_TECH="$PAIR/cawmmunity.tech" node --test --test-concurrency=1 --test-timeout=90000 *.test.mjs
node journey.mjs local "$PAIR" "$OUT/local" chromium privacy
node journey.mjs codes "$PAIR" "$OUT/guide" chromium privacy
node journey.mjs tech "$PAIR" "$OUT/journal" chromium privacy
~~~

The last two checks contact the named public sites signed out and require this exact revision. Use a private output directory for screenshots. The first guide request after deployment still served 17.4.10. The Journal custom domain also briefly served the prior revision. At 19:14:32–33 UTC all four addresses matched the new HTML after the provider-style inline challenge was excluded. The browser checks then confirmed both public domains without a second deployment.

Eight local and eight public visits covered 390 × 844 and 1440 × 900 in English, 820 × 1180 in Japanese and 360 × 780 in Persian. Each local phone run at 390 pixels also switched through all 29 languages. The test checks the wording, keyboard or touch interaction, viewport fit, browser storage and requests on opening. Hardware and Safari were not tested in this round.

## Recovery stays separate

[The single notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) keeps the exercise on hold. Anyone may inspect the examples alone. Two copies from one producer remain practice. A witnessed return needs separately held ordinary archives before an outage, an independently authenticated outside reference, a witness with a separate route, prior private agreement and a successful reconstruction with the builder offline. Keep objections and missing evidence visible without exposing participants. No trial, checkpoint, public Sepolia or payment claim follows from these website results.
