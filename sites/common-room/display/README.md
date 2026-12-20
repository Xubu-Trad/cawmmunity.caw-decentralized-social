# The Common Room · Reading 17.2

[Open the Journal](https://cawmmunity.tech/) · [Practice wallet](https://cawmmunity.tech/#wallet) · [Developer guide](https://cawmmunity.codes/) · [Language and post translation](../reading/README.md) · [Release code](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/c8680c268fe2c6562e7b6a8a308215d4130dc882/sites/common-room/display)

## What changed

A reader turning a tablet should see one frame around the display with Explore in its saved position or near the lower right of the scene. In a repeat signed-out check of the guide, Edge still showed a portrait frame 350 milliseconds after switching to landscape. Explore was 390 pixels from the scene's right edge. Earlier visits had passed.

The old controller stored the previous display size as pixels on the frame and queued updates for the next animation callback. Delaying those callbacks reproduced the problem on both pages. In the Chromium control, only **8 of 24** frame checks and **9 of 24** Explore checks passed. This establishes a way to reproduce the symptom. It does not establish the cause of every iPad report.

The [new layout](viewport.js) sizes the fixed frame from the browser's own layout at normal zoom. A magnified screen or an inset visible area during typing can still require measured offsets. They are removed on return to normal size. The [build](build.mjs) changes Explore to reposition on resize and layout notifications, independent of animation. Each site changes its reading script, stylesheet and the version label on two pages. No theme art, visitor records, host bindings, authentication rules or on-chain programs changed in this point release.

## How we tested

The [delayed animation trial](delayed.py) holds the site's animation callbacks on a local copy while changing size six times per visit. It measures the four physical gaps, horizontal overflow and the distance from Explore to the picture. It then releases the callbacks and checks the final position. The [scale test](scale.py) moves Explore, reloads, changes magnification, rotates, returns to normal and resets the saved location. It uses English and Persian.

**Mobile WebKit limitation.** The first single-resize run failed. On this machine the driver can update `innerWidth` while retaining the previous document width. A [blank control](blank.py) with no application code showed the problem too. On WebKit touch profiles the rotation trial therefore includes a second change of one pixel in height. It checks the target dimensions as well as the three-pixel frame gap, with the same animation delay throughout. Keep the single-step observation separate. This cannot substitute for a physical iPad. Other engines and desktop WebKit use a single step.

On an iPhone or iPad, use a private Safari tab, select your language and turn the device in both directions. Collapse and expand the browser bars, open Explore, try a different frame, pinch to zoom and open the keyboard in a search field. Check the bottom corners, confirm Explore can be reached, then reload. For the account check use unrelated consenting profiles. Never attach names, account details or browser records in a public report.

## Publication on 20 December 2026 UTC

| Site | Published UTC | Version | Prior | Source at host |
| --- | --- | ---: | ---: | --- |
| [cawmmunity.codes](https://cawmmunity.codes/) | 18:19:08 | 40 | 39 | `6077b5fbdbd58a3856e8c2dd328859281e15c1f0` |
| [cawmmunity.tech](https://cawmmunity.tech/) | 18:22:16 | 37 | 36 | `73485b4020268f73a3b241958965db1e852f6e91` |

The host reported success and public access on each existing project. The guide went first. Both custom URLs returned HTTPS 200 with no-store HTML, version **Reading 17.2 · The Common Room · c8680c268f · 2026-12-20**. To undo the pairing, return the Journal to version 36, then the guide to 39. Preserve current website records, access and service bindings.

### Recovery of the release

The [build record](build-172.json) lists the inputs touched by this series and each worker's SHA-256. We verified the 283 source files in our temporary public checkout against GitHub. Two older evidence files had changed since the earlier rehearsal, so we retrieved the current files and checked the IDs again before running the build. With the [repeat script](reproduce.mjs), the regenerated workers and file manifest matched the candidate exactly. The local reproduction uses placeholders for hosting metadata. No real website state or private configuration is needed. A trace of the build and its children showed local socket pairs for process communication and file transfers, with no Internet sockets or connection attempts. The repeated 67 unit checks and [practice comparison](../offline/README.md) passed.

### Public delivery has an important limit

All 34 [application files checked in browser verification](public-172.json) matched the release by digest. Both www addresses and both partner-page links preserved the selected Xubu theme on redirect. In an [additional strict comparison](https-172.json), 14 script and stylesheet responses matched. **The two raw homepage responses failed exact comparison.** On [four further reads](markup-172.json), every saved byte before and after the insertion still matched. Each page had one additional 1,114-byte inline script immediately before the end of the body. It varied between requests. Markers match [Cloudflare's documented browser challenge](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/). Those markers alone cannot establish who added the script. We found the original policy header intact on all four responses. No exception was added for this script.

In [six browser checks](browser-policy.json), each homepage had the additional script tag. Each recorded two enforced inline script violations. None recorded a resource loaded from the challenge path. These observations are limited to the requests and profiles tested. They cannot establish that a hosted origin will always deliver unchanged code. Keep recovery independent of that origin and verify a public checkout against a separately chosen revision.

### Signed-out and local checks

* The [record](public-172.json) summarizes 172 checks on 10 fresh public profiles across Firefox, WebKit and Chromium. The Journal returned ten uncached guest responses with no personal controls. The 116 local identity checks used fictional identities, including separate browsers. Real provider sessions on independent devices remain unverified.
* Across the two sites and three browsers, 174 language configurations passed 2,088 rendering checks. These check layout and switching, leaving translation quality for native readers. There were 42 checks of attachments, 153 of posting and the translation interface with a simulated translator, and 24 delayed account refresh checks.
* All 48 positions passed in installed Windows Chrome and Edge. A separate, faster test recorded 160 measurements across 32 window changes. All four frame edges were three pixels from the display in every sample. In one Chrome guide measurement taken at 0 ms, Explore still occupied the previous position. It was correct at the first animation callback, the second callback, 350 ms and 800 ms. There were no placement misses at those four points across either site. These samples cannot establish that a device never paints a transient state.
* All 72 turns with animation withheld and 44 pinch and placement checks passed. We also checked 478 layout conditions across 28 profiles, 390 theme and import conditions and 36 transitions between new and previous versions. Remaining limitations include physical devices, assistive technology, a real software keyboard and review by native speakers.
* Three fresh browsers passed 135 practice checks on the public Journal. They exercised simulated registration, deposits, social costs, earnings, staking, handoff, withdrawal and recovery after export, with page network access blocked during practice. The first attempt used a loose copy of the test with its adjacent Python reader missing. It stopped when checking the export. The same test and reader verified against GitHub passed from the complete source tree. No real payment, wallet connection or signing is enabled.
* Built-in public text translation remains preliminary. English to Japanese was downloadable in Chrome. English to Persian was unavailable in both installed browsers, and Edge reported no model for the five tested pairs. The additional [real Japanese example](../reading/model171.json) used the same reader on 17.1. See the [follow-up with real downloads](#which-public-posts-translated-offline). The original remains available.

The websites still depend on a hosting service and on a provider for website accounts. Public discussion is public, including Whispers. Practice exports are private local simulations. Treat them as editable records with no ownership or payment authority. A working website cannot establish independent custody of a funded archive or prove public finality.

### Were any theme previews missing?

Some early screenshots showed empty tiles. We opened the public theme picker in six more fresh profiles and checked the image itself, including the lower rows. At the first sample 6 to 12 previews had a nonzero natural width. After scrolling to each tile and waiting for decoding, [all 72](loaded-themes.json) had a distinct path within each picker, a decoded bitmap and a visible box. Each source was at least 1,145 pixels wide. These are three viewport checks per site in WebKit and Firefox. Physical iOS is still untested.

| Site | Phone, first read | Tablet, first read | Desktop, first read | After decoding |
| --- | ---: | ---: | ---: | ---: |
| Journal | 12 | 11 | 12 | 36 / 36 |
| Guide | 6 | 10 | 6 | 36 / 36 |

The first measurement depends on network and rendering time. The recorded wait for each image begins after scrolling that tile into view. It does not measure total page load. The [test](../tests/loaded_themes.py) saves three screenshots per viewport. It requires signed-out, read-only access. It blocks requests to authentication routes and the public feed.

A [later HTTPS check](rechecked.json) repeated seven script and stylesheet comparisons on each site. All 14 still matched the earlier delivery by digest. Both homepages still showed Reading 17.2 and cache restrictions, with different raw HTML hashes. The origin delivery limit above still applies.

### Which public posts translated offline?

We checked [five English language pairs](models.json) with the published 17.2 Journal reader using installed Chrome 159. The test opened a new temporary profile for each target, chose the language on arrival and asked Chrome to prepare an available language pack. It then cleared the source selection, switched the page offline and presented a fictional post about a bird above a bridge and a nested reply about a camera. Neither example was in the local phrase list. We did not sign in, open a visitor's conversation, upload either example or change the site.

| Reader language | Observed result |
| --- | --- |
| Japanese, Spanish, French, Simplified Chinese | Each rendered the post and the reply with automatic source selection. All eight originals could be restored, then switched back. No page request was made during those offline readings. |
| Persian | Chrome reported the pack unavailable. No arbitrary translation was credited. |
| Other language pairs | Not exercised with a real model in this test. |

This checks language labels, script or a small vocabulary sample and reversibility. It does not grade fluency or verify a download on someone else's device. The installed browser may make its own network requests for language data during setup. The zero counts refer to the test page after going offline.

In a [separate offline test](glossary.json), both Chrome 159 and Edge 159 displayed all 38 short phrases for every directed pair of the 29 catalogs. Each browser exercised 812 directions and 30,856 readings. Of those, 30,592 matched their exact target entry, 56 were unchanged spellings, 28 had the same source word for two greetings and 180 had it for two forms of thanks. The reader uses the first matching phrase in those cases. Across the same cases, 30,799 readings offered a reversible change and 57 left the original visible. No other substitution or page request occurred. These numbers measure consistency against the shipped dictionary. They cannot establish translation quality.

Both browsers kept two arbitrary English originals visible when asked to read in Persian without a model. One message showed an automatic explanation. The other needed a source choice first. An early test expected both messages to show a reason immediately and another checked the display before its queued update. The current check records both states, requires a reason after explicitly choosing English and counts neither example as translated.

To repeat, install Node Playwright and use your own installed Chrome and Edge. The [language model check](model172.mjs) takes one or more target languages. It may download a language pack in each temporary profile. The [phrase check](glossary.mjs) does not request a pack. Preserve any unavailable or incomplete results.

```bash
w=$(mktemp -d)
d=sites/common-room/display
node "$d/glossary.mjs" "$w/phrases" "Reading 17.2 · The Common Room · c8680c268f · 2026-12-20" chrome msedge
node "$d/model172.mjs" "$w/models" --prepare-in-temporary-profiles ja es fr zh-Hans fa
```

## Repeat from a clean checkout

Start from this revision with LF line endings and the [Linux build setup](../inputs/README.md). Use Node 24 with Python Playwright for the browser tests. We used Node 24.20.0. The build regenerates the previous public releases with placeholders for private hosting metadata. **Keep the output local.** The local files cannot replace either site's database or access settings.

```bash
set -euo pipefail
umask 077
w=$(mktemp -d)
r=sites/common-room
l=sites/clear-light/preview.mjs
node "$r/display/reproduce.mjs" "$w/run"
pair="$w/run/pair"
previous="$w/run/reading171/pair"
cmp "$pair/build.json" "$r/display/build-172.json"
CAW_PAIR="$pair" node --test --test-concurrency=1 "$r"/*.test.mjs "$r/reading/detect.test.mjs"
python3 -I -B "$r/offline/compare.py" > "$w/trial.json"
cmp "$w/trial.json" "$r/offline/comparison.json"
```

The optional control deliberately attempts to reproduce the prior fault. It requires at least one old frame to fail while callbacks are withheld. Record whether that happens on your system. Run the new checks independently of the control.

```bash
python3 -B "$r/display/blank.py" > "$w/blank.jsonl"
python3 -B "$r/display/delayed.py" "$l" "$previous" "$w/control" --control chromium
```

```bash
for check in delayed scale; do
  python3 -B "$r/display/$check.py" "$l" "$pair" "$w/$check"
done
for check in layout identity studio attachments public_text wallet_flow locales; do
  python3 -B "$r/tests/$check.py" "$l" "$pair" "$w/$check"
done
python3 -B "$r/reading/pause.py" "$l" "$pair" "$w/pause"
python3 -B "$r/reading/coexist.py" "$l" "$pair" "$w/coexist" "$previous"
```

The next group reads live sites in fresh profiles. It expects the version above. A later release will need its own manifest and test. The final three commands require Playwright for Node and installed Chrome and Edge. The observation script records five samples per rotation, including the first read before paint.

```bash
python3 -B "$r/display/policy.py" "$w/policy"
python3 -B "$r/tests/loaded_themes.py" "$w/loaded"
node "$r/display/recheck.mjs" "$r/display/https-172.json" "$w/recheck.json"
python3 -I -B "$r/display/markup.py" "$pair" "$w/markup.json"
for site in codes tech; do
  python3 -B "$r/tests/public.py" "$pair/build.json" "$w/public" "$site"
done
python3 -B "$r/tests/wallet_flow.py" --public-simulation "$pair" "$w/public-wallet"
stamp="Reading 17.2 · The Common Room · c8680c268f · 2026-12-20"
node "$r/display/native.mjs" "$w/native" "$stamp" chrome msedge
node "$r/display/packs.mjs" "$w/native" "$stamp" chrome msedge
node "$r/display/observe.mjs" "$w/turn" "$stamp" msedge chrome
```

For a strict check including raw HTML, run `python3 -I -B "$r/display/delivery.py" "$w/https.json"`. It exits unsuccessfully if any file differs, including the extra markup we recorded. Preserve the report and inspect the difference before drawing conclusions. Do not relax the page policy to make this pass.

[Please report a mismatch](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues) with the public version, browser engine, display size before and after, approximate zoom, observed gap and device type. Distinguish a physical browser from emulation. Avoid personal information, public screenshots of account controls and raw request records.
