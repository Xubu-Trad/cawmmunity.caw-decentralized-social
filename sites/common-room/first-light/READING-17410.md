# Reading 17.4.10 · First Light

30 December 2026 UTC · [Paired source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/d357d181e4f8fb1e29002bfd6c2eae64ee184fe4/sites/common-room/first-light) · [Measurements](reading-17410.json) · [Previous release](READING-1749.md)

**Independent recovery remains on hold.** [Issue 103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is the shared notice. No collection, handoff, outage or restart is scheduled. These website checks say nothing about independent custody or checkpoint trust. Public Sepolia, signing and real payments remain disabled.

## What readers can check

On either site, select Persian, Arabic, Hebrew or Urdu. Open Theme and look at the twelve solid colours. The scarlet code should read `#A21A30` with the number sign at the left. The grid still follows your reading direction. In the custom editor, selecting a blank colour preserves its key. Changing the panel colour updates the colour picker.

In the previous release the browser followed the surrounding text direction. It put the number sign at the end of four codes that start with letters. [The fix](palette.mjs) sets the reading direction for the codes and isolates the fixed text inside selection lists. Stored values, translated names and the page direction are unchanged. The new release note covers all 29 choices. Translations remain preliminary.

## Deployment

| Public site | Version | UTC | Sites source | Rollback version |
| --- | ---: | --- | --- | ---: |
| [Guide](https://cawmmunity.codes/#changes) | 54 | 16:27:25 | `fb5bb2654b02e742c9fd508ef145159ceacddc6c` | 53 |
| [Journal](https://cawmmunity.tech/#journal) | 50 | 16:31:55 | `0fc073d81b772ae1688d895fdbf8fc9c3a425dfc` | 49 |

Both sites show `Reading 17.4.10 · First Light · d357d181e4 · 2026-12-30`. For each, only the two HTML pages, `i-tools.js`, `i18n.js` and the compiled server file changed in the staged project. The Journal API, database bindings, public access, login rules, all 84 language files and 837 embedded pictures per site stayed the same. The measurement file lists the rollback sources. Use the existing projects and preserve the live database.

## Public version check

The service reported Journal version 50 at 16:31:55 UTC. Our first public file check and fresh Edge visit still saw 17.4.9. At 16:32:37 UTC the Journal page still matched the earlier build after accounting for one extra inline tag. At 16:33:17 UTC cawmmunity.tech returned 17.4.10. Both domains and both hosting addresses matched the new build after the extra tag described below was accounted for. We reran the public checks. No second publish was needed. The cause of the delay is unknown.

## Evidence

- Signed out in Edge 159.0.4402.78, we checked Persian at 360 px, Arabic at 390, Hebrew at 820, Urdu at 1440, Japanese at 820 and English at 390 on each domain. Across 144 swatch observations, 32 were out of order before and zero after. We measured the character positions on the page. Some first captures caught thumbnails still loading. A second pass waited for all seven library images to decode before recording the same checks. We checked 24 native option labels per visit in the document. We did not inspect a physical phone’s system picker.
- The public checks matched 98 guide files and 99 Journal files, including 84 language files each. All 96 checked artwork files per site matched the expected hashes. Both cross-site links returned 308. The strict transport header specified 86,400 seconds. Each homepage had one extra inline script with challenge markers. Edge blocked inline execution. Removing just that tag for comparison produced the exact built page. The markers alone cannot tell us who inserted it. No policy was relaxed.
- We checked four public layouts per site, the plain controls, rotation, reload and twelve public release-note views across the pair. On the Journal we also checked the sign-in help from the guest profile and General discussion. A public Japanese reply translated into English, restored the original and translated again after reload at 390 and 1440 px. This verifies delivery for that example. It does not assess translation quality or every pair.
- On each site, the gallery showed 19 illustrated choices, seven in More themes. Roseglass and Northlight loaded at all four sizes. We exercised motion, pause and resume at 390 and 1440 px in English. The other visits used reduced motion.
- Locally, 95 of 95 checks passed with zero skipped. An earlier preview passed 94 of 95 because an assertion still expected the previous release wording. We updated that check and preserved the language file checks. The local browser checked all 29 choices on each site and two isolated fictional profiles at phone and desktop sizes. Twelve simulated sign-in returns made zero personal reads before approval. All twelve signed out to guest.
- Four fictional Journal sessions checked activity, personal filtering, automatic translation and sign-out. Following had 16.55 to 1 contrast in the tested palette. An intentionally short language download retained the original and translated on retry. The simulated sign-ins used no external accounts. Physical Safari and Android, unrelated hosted accounts and the reported Mac sign-in failure remain open.

## Space for future illustrations

We repeated the [four packaging choices](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/32887cf0b06ecae70ddb190b136e20bcde413aba/sites/common-room/first-light/GALLERY-BUDGET.md) using this exact source, date and label. The image bytes are identical across the four choices. The builder verifies 925 images per site. Every variant is strictly below 33,554,432 bytes. Only the first row is live.

| Covers loaded on demand | Guide bytes | Journal bytes | Journal headroom | Saved per site |
| --- | ---: | ---: | ---: | ---: |
| None · live | 33,159,641 | 33,276,649 | 277,783 | 0 |
| roseglass | 32,030,359 | 32,147,367 | 1,407,065 | 1,129,282 |
| northlight | 32,076,673 | 32,193,681 | 1,360,751 | 1,082,968 |
| roseglass + northlight | 30,944,159 | 31,061,167 | 2,493,265 | 2,215,482 |

Keep the eight current main covers embedded while they fit. Optional delivery trades availability for space. We checked both optional collections together in a local build, with eight visits using the source and eight with that source unavailable. The second group received local replacement covers with `no-store`. This is an illustration test only. No new artwork shipped in this correction.

## Reproduce

Use Node 24 in this directory at the evidence revision. Start with the [pinned 17.3 inputs](../inputs/README.md) and [paired builder instructions](ART-AND-QUOTES.md). Set `CAW_BEFORE` to that absolute input pair, `PAIR` to a fresh absolute output path, `CAW_PLAYWRIGHT` to local Playwright and `CAW_BROWSER` to Edge. Choose fresh result names. The comparison script was added after publication. Live commands can detect a later release or a removed reply. Keep post text and sign-in details out of reports.

~~~sh
node build.mjs "$CAW_BEFORE" "$PAIR" d357d181e4f8fb1e29002bfd6c2eae64ee184fe4 2026-12-30
export CAW_TECH="$PAIR/cawmmunity.tech"
node --test --test-concurrency=1 --test-timeout=90000 *.test.mjs
node sign-in-return.mjs "$PAIR" chromium
node journey.mjs local "$PAIR" local-palette chromium palette
node journey.mjs local "$PAIR" local-reader chromium
node journey.mjs local "$PAIR" local-help chromium help
for site in codes tech
do
  node public-files.mjs "$site" "$PAIR" "$site-files.json"
  node journey.mjs "$site" "$PAIR" "$site-palette" chromium palette
  node journey.mjs "$site" "$PAIR" "$site-gallery" chromium gallery
  node journey.mjs "$site" "$PAIR" "$site-help" chromium help
  node journey.mjs "$site" "$PAIR" "$site-reader" chromium
done
node compare-17410.mjs "$PAIR"
node journey.mjs tech "$PAIR" translation-phone chromium read-reply 390 13 14
node journey.mjs tech "$PAIR" translation-desktop chromium read-reply 1440 13 14
~~~

To run the fictional Journal checks, prepare `CAW_LANGUAGE_FILES` using [the local language file instructions](STREAMS.md). Leave `CAW_PACK_CDN` unset. Use a fresh directory for each run.

~~~sh
node journey.mjs local "$PAIR" local-streams chromium streams
CAW_TEST_SHORT_LANGUAGE_FILE=1 node journey.mjs local "$PAIR" local-short chromium streams 390
~~~

For the previous reading, use the same browser harness with a separate pair built at `71f3f5b0032f6cc4dd4fbbd37a20a7c789db034a` and select `palette-before` instead of `palette`. For the size comparison use the [four builds](GALLERY-BUDGET.md) with `d357d181e4f8fb1e29002bfd6c2eae64ee184fe4` in place of `preview` in every command. The exact label matters.
