# Returning to the Journal · Reading 17.4.4

The [Japanese feedback in #107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8137288527) describes three moments where a visitor can get stuck. These checks use fictional profiles on loopback or a fresh, signed-out browser. Anyone can repeat the website checks without a ChatGPT account. They do not change the [archive exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).

## What to try

* Open [General](https://cawmmunity.tech/#journal/general) directly. From the tabs above the discussion, return to the Journal, visit Threads and try [Samples](https://cawmmunity.tech/#journal/samples). The separate link back to a board still works. At narrow widths, the row must stay usable.
* Choose Japanese. Use **簡易表示** for plain reading, choose the light option under **テーマ**, then press **簡易表示** twice. The first press restores the illustration. The second returns to light. The switch keeps its name and position and reports whether plain reading is on. Try Space with focus on the switch.
* Read the help under the sign-in link. If the account picker offers a control to forget a saved entry, the suggestion refers only to that entry. Never delete the account. A tester reported that signing back in helped. We do not know what caused the provider error. No login is needed for this review.

## Repeat on a disposable local copy

Start at the [tested source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/69fa59b491cf501174cd34b87a7d353e3e41c4af/sites/common-room/first-light), using LF files, Node 24, the [original public website inputs](../inputs/README.md) and Playwright with installed Chromium, Firefox and WebKit. If needed, set `CAW_PLAYWRIGHT` to the absolute path of the Playwright package. Use system fonts for the scripts you test. A missing font can hide an overflow or turn labels into squares. Use fresh output folders. The build stamps the given commit into its output.

```sh
set -eu
umask 077
w=$(mktemp -d)
r=sites/common-room
f="$r/first-light"
revision=$(git rev-parse HEAD)
test "$revision" = 69fa59b491cf501174cd34b87a7d353e3e41c4af
node "$r/transport/reproduce.mjs" "$w/before"
node "$r/lanterns/build.mjs" "$w/before/pair" "$w/night" 54cef3a836741f0147a3e4913348fc06e13038d3
export CAW_BEFORE="$w/night"
node "$f/build.mjs" "$CAW_BEFORE" "$w/pair" "$revision" 2026-12-28
export CAW_TECH="$w/pair/cawmmunity.tech"
node --test --test-concurrency=1 "$f/languages.test.mjs" "$f/notice.test.mjs" \
  "$f/journal.test.mjs" "$f/journal-isolates.test.mjs"
for engine in chromium webkit firefox; do
  node "$f/journey.mjs" local "$w/pair" "$w/$engine" "$engine"
  node "$f/journey.mjs" local "$w/pair" "$w/long-$engine" "$engine" long
  node "$f/journey.mjs" local "$w/pair" "$w/controls-$engine" "$engine" widths
done
node "$f/results.mjs" "$w/pair" "$w/chromium" "$w/firefox" "$w/webkit"
node "$f/long-results.mjs" "$w/pair" "$w/long-chromium" "$w/long-firefox" "$w/long-webkit"
```

The published [control summary checker](results/controls.mjs) is optional. It lives in the subsequent evidence commit. Leave the tested checkout as it is. Set `controls` to the absolute path of that file in your separate evidence checkout, with its sibling directory structure intact.

```sh
node "$controls" "$w/pair" "$w/controls-chromium" "$w/controls-firefox" "$w/controls-webkit"
```

On machines with less memory, append one width at a time to `widths` or `long`. Give each run a separate output directory. Pass all directories for that test to the matching checker. Use 320, 390, 820 and 1440 for controls. Long threads use 360 instead of 320.

**Read the first failure.** The control checks measure every language on each site in illustrated, plain and restored views. They check the lowercase public wordmark, both computed font families and case handling. Cinzel can draw lowercase letters as capitals even when the underlying text is correct. A browser without Lora will substitute a font. Check the actual appearance too. A button moving by more than two CSS pixels, a clipped label beyond the two-pixel allowance, a target smaller than 43.5 CSS pixels, overlap or more than one pixel of horizontal overflow fails. Missing, duplicated or mixed-release measurements fail the summary. A report hash identifies a particular run. It cannot prove who ran it or establish that a translation reads naturally.

The account checks use a second tab in a local test context with a fixture session. A copied return URL, one older than five minutes and one containing a duplicate marker must each leave the tab signed out. The marker must disappear. The checks never go through a live account picker. Real devices and the identity service need separate review.

## Optional public comparison

The first Edge run exposed a timing assumption in the check. Use the [corrected check and repeat instructions](#a-slow-feed-and-a-missing-link) from this evidence checkout when comparing Journal routes. Keep the built pair unchanged. Run this part while the domains report the same edition. It uses ordinary read requests with no sign-in. Use the same build as above. Keep personal data, screen captures of community posts and account details out of public reports.

```sh
for zone in codes tech; do
  node "$f/public-files.mjs" "$zone" "$w/pair" "$w/$zone.json"
  for engine in chromium firefox webkit; do
    node "$f/journey.mjs" "$zone" "$w/pair" "$w/$zone-$engine" "$engine"
  done
done
node "$f/results.mjs" "$w/pair" "$w"/codes-* "$w"/tech-*
```

Keep browser and device details in your own notes. If you wish to report a difference, the edition, public page, action and first unexpected result are enough for [#107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107). Keep the first failure. If a site has advanced, compare that edition with its own source.

## Domain checks

2026-12-28 UTC

[DNS observations](results/domain-reading.json) · [HTTPS observations](results/landing.json)

BIND validated all 18 direct lookups. Each of three resolver routes returned the signed delegation record (DS), apex address record (A) and www alias (CNAME) for both domains. Each alias points to `custom-domains.chatgpt.site.` The provider's address returned an unsigned answer on all six routes. A lookup that followed that alias to its address had no authenticated-data flag. This is a limit on DNSSEC coverage for the complete www lookup. The three routes can share infrastructure.

All eight HTTPS checks passed certificate and hostname validation. Both www hosts returned 308 to the correct apex and preserved the test query. Each apex returned 200. All eight responses sent `Strict-Transport-Security: max-age=86400`. This is a snapshot, with no change to DNS, hosting settings or access.

From this directory with Node 24, Python 3 and current BIND tools and root trust anchors on Linux, run these optional checks. They send ordinary requests to the named public domains and three public resolvers. You can inspect the saved results offline instead. Share only unexpected differences if helpful. No device details, screenshots or raw network logs are needed.

```sh
node results/landing.mjs
python3 -IB results/domain-reading.py
```

Compare the host, redirect target, header and record types. Time, addresses, keys and provider behavior can change. Check validation status alongside any old values. [BIND delv](https://bind9.readthedocs.io/en/stable/manpages.html#delv-dns-lookup-and-validation-utility) · [DNS authenticated-data flag](https://www.rfc-editor.org/rfc/rfc4035.html#section-3.2.3).

## Document delivery

[Six public reads](results/document-check.json) · [Read-only check](results/document-check.py) · [Existing transport check](../transport/check-delivery.py)

In 6 of six responses the raw page contained an extra 1,114 bytes. Each addition matched the previously recorded loader after the checker verified the two varying fields against that response. The rest of each document matched the compiled page byte for byte. The page policy matched the build and allowed only same-origin scripts. The separate signed-out browser runs recorded 104 inline policy reports. Repeated reports can come from repeated page loads.

The checker does not execute the added code or fetch its target. These samples cannot identify the party that added it, establish what a downstream script does or guarantee future delivery. Do not relax the policy to silence a report.

For a repeat, use this evidence checkout with the adjacent transport directory and the earlier build output at `$w/pair`. Use a fresh build if the live version changes. The command sends ordinary HTTPS requests to the two public homepages and keeps no response identifiers.

```sh
python3 -IB sites/common-room/first-light/results/document-check.py "$w/pair"
```

## A slow feed and a missing link

[First failure and repeats](results/guest-ready.json) · [Earlier test at line 83](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/69fa59b491cf501174cd34b87a7d353e3e41c4af/sites/common-room/first-light/wayfinding.mjs#L83) · [Updated check](wayfinding.mjs)

The first live Edge run stopped at 390 pixels in English. The test counted no sign-in link after two animation frames. The tabs can appear before the posts arrive. The first run did not record whether it was still loading. We kept that failure and reproduced the timing with a held read on a local copy. The published page stayed the same.

The revised test waits only if the loading indicator is visible. It then requires exactly one guest bar, one sign-in link with the right return destination and no personal controls. The public runs saw the loading indicator 16, 16, 14 times respectively in Edge, Firefox and WebKit. A visible indicator is normal while waiting for a response. Those are observations of individual transitions, not additional screens.

In nine loopback cases the link count changed from zero to one when the held read finished. Each case also returned a temporary server error and separately removed the link from a completed fixture. Both faults still made the check fail. No account, external request or guest write was needed. The release bundle is unchanged. The additional files cover review and testing only.

[Japanese board directory](results/boards.json) · [Photo check](results/board-check.mjs)

An early tablet capture showed empty squares while pictures were arriving. A fresh signed-out browser scrolled through the Japanese directory. It decoded all 29 topic images, five chapter images and the banner. Each file matched the built copy and all 35 file hashes differed. This checks one preset. It does not measure visual similarity across themes. The public photo check accepts only the fixed directory and public assets.

To repeat, keep the same built pair from the source revision above. Run the following from the evidence checkout. The first loop stays on a local server. The second loop and directory check use the public Journal. Run those only while the live edition matches.

```sh
f=sites/common-room/first-light
for engine in chromium firefox webkit; do
  node "$f/results/pending.mjs" "$w/pair" "$engine"
done
for engine in chromium firefox webkit; do
  node "$f/journey.mjs" tech "$w/pair" "$w/guest-repeat-$engine" "$engine"
done
node "$f/results/board-check.mjs" "$w/pair" "$w/directory"
```
