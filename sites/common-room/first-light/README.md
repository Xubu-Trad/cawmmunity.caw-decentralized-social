# First Light · Reading 17.4.7

[Journal](https://cawmmunity.tech/#journal) · [Guide](https://cawmmunity.codes/#changes) · [Using the reader](STREAMS.md) · [Browser and release checks](results/journal-streams.json) · [Website source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/612e29015a1c36289668076dc29b7db8f3e075a7/sites/common-room/first-light)

**2026-12-29 UTC.** The guide v51 and Journal v47 are public. Open [this Japanese discussion](https://cawmmunity.tech/#journal/post/13) in English to try translation on your device. If your browser needs the Japanese to English pack, use **Download & translate** under the reply. The first download can use up to 41 MB. Compare it with **Show original**.

**Latest activity** shows public posts and replies from the Journal and every board. Follow the board label or open a parent card to read the discussion. **My activity** keeps posts involving you together after sign-in. A profile starts with the author's posts. Choose Replies or reCAW for the other views. The selected Following button has dark text. Find Sign out in the Journal, in Explore or beside your name in the profile editor.

See [quotes and reCAWs](QUOTATIONS.md), [returning to the same tab](RETURNING.md) and the [discussion of the five Japanese examples](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8154564608). A hosting sign-in error can still interrupt entry. The [independent recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains on hold. Practice uses fictional balances. This website release makes no public blockchain change.

## Earlier release · Reading 17.4.4 · 28 December

[General](https://cawmmunity.tech/#journal/general) · [Samples](https://cawmmunity.tech/#journal/samples) · [Guide](https://cawmmunity.codes/#changes) · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/69fa59b491cf501174cd34b87a7d353e3e41c4af/sites/common-room/first-light) · [Repeat the checks](CONTROLS.md) · [Release record](results/reading-controls.json) · [Domain checks](CONTROLS.md#domain-checks)

**28 December 2026 UTC.** A [visitor testing Japanese](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8137288527) had to hunt for a way back from General and Samples. The same four Journal links now stay above both views. The board link is separate. **Plain** stays in the same place when you press it. Choose the paper shade under **Theme** and use Plain again to restore the artwork.

| Public site | Version | UTC | Hosted source | Previous |
| --- | --- | --- | --- | --- |
| [cawmmunity.codes](https://cawmmunity.codes/#changes) | v48 | 05:13:25 | `8f3379a5fd42aab74813731749454dad53bd5b17` | v47 |
| [cawmmunity.tech](https://cawmmunity.tech/#changes) | v44 | 05:19:05 | `23b6a0149cc67bdeab5ec0d3744e60577b87c177` | v43 |

**Account picker.** General has a usable return link before a click. The help explains how to retry if the provider reports `chatgpt_account_missing`. A saved picker entry is separate from the account itself. We have no confirmed diagnosis for the provider error. Sign-in and account permissions are unchanged.

**How we checked.** [Signed-out browsers](results/navigation-browsers.json) recorded 28 public views and 44 frame checks in Edge, Firefox and Linux WebKit. The checks used read requests only. Each site returned the expected 39 static files. [Six homepage checks](CONTROLS.md#document-delivery) verified the served markup separately. All six responses included the previously observed inline loader. Its origin remains unverified. Testers still need to check physical devices and live account selection.

The [first live Edge check](CONTROLS.md#a-slow-feed-and-a-missing-link) found no sign-in link before the test had confirmed the feed was ready. We reproduced the timing on a local copy and kept both the failure and the corrected runs. [The 35 images in the Japanese Boards directory](results/boards.json) matched the compiled files.

The local checks exercised 696 combinations of site, language, browser and width. The smallest control measured 44 CSS pixels. The largest movement of the Plain control measured 0 CSS pixels. In all six two-profile cases a copied, expired or duplicated return stayed signed out in another tab. [Long discussions](results/navigation-threads.json) retained the draft across 12 local cases. Both systems passed 43 tests on disposable copies, including competing image uploads. These results do not demonstrate concurrent production writes or language approval.

**Scope.** This release changes reading and navigation only. It leaves the [archive exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103), frozen tools and evidence requirements unchanged. The practice wallet uses fictional balances. Public signing, payments and private messaging stay off.

## Earlier release · Reading 17.4.3 · 28 December

[Journal](https://cawmmunity.tech/#journal) · [Guide](https://cawmmunity.codes/#changes) · [Exact source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/12d3c84c7956496b0806fa1eec9916318c928200/sites/common-room/first-light) · [Repeat the checks](PLACE-TEST.md) · [Release record](results/reading-place.json)

**28 December 2026 UTC.** In our test, liking reply 30 closed the reader and dropped replies 26–50 from view. Now the action checks the result in place. Loading an older page also leaves text you expanded on the first page open.

| Public site | Version | UTC | Hosted source | Previous |
| --- | --- | --- | --- | --- |
| [cawmmunity.codes](https://cawmmunity.codes/#changes) | v47 | 02:01:56 | `0fc7d199f09c22109731dda8165b86959745b2e8` | v46 |
| [cawmmunity.tech](https://cawmmunity.tech/#changes) | v43 | 02:09:45 | `017bbfbe9a13df1d303b76b8a898afccc6810484` | v42 |

**First visit.** A language file can finish loading while someone holds the confirmation button. The label and page now wait for release so the button stays under the reader’s finger. Dragging away keeps the preview open without saving. [Repeat the delayed file check](first-press.mjs).

The Guide reached v46, Reading 17.4.2, before the Journal. A signed-out Japanese test at tablet size in WebKit GTK left its language dialog open after the file arrived. The Journal stayed at v42. Local timing tests separately reproduced a moving button. The [first adjustment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/4473fde7d5a41d87cd52aeae2fb17ab9f020bde9) caught pointer events. After [fixing the test’s route](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/bb58ada47e002795ff10c71dd0e9423780b1e8ee), Firefox sent a mouse press without a pointer event. The current source handles that case too. These cases explain why we changed the controls. We could not establish the exact cause of the earlier hosted timeout. The previous fully paired versions were Guide v45 and Journal v42, both 17.4.1.

A failed confirmation offers a **Refresh** read without sending the action again. A different viewer or an unrelated board cannot confirm a change. If you remove a share from your profile or unfollow someone on Following, the filter still refreshes. The [reader code](reading-place.js) and [long conversation test](long-pages.mjs) show those boundaries.

- **Local tests.** Three engines checked English at 390 and 1440, Japanese at 820 and Persian at 360 CSS pixels. The [12 long discussions](results/long-discussions.json) used 123 fictional entries per screen, including 56 replies and 50 board posts. They made 156 fictional writes and attempted 180 reads of individual results. The maximum measured scroll change was 0 CSS pixels. Signed-out writes were zero. All 40 offline tests passed. The 11 paired writes used two independent connections to a temporary SQLite database. The measured intervals overlapped in 10 cases. The ordinary local browser checks included returning to a draft, posting a captioned image, adding a reply, changing profiles, and rejecting missing or altered translations.
- **Signed-out HTTPS.** [Browser results](results/reading-browsers.json) distinguish local writes from public reads. All 28 public browser cases used read-only requests. All 12 Journal profile checks invited the visitor to sign in. Each domain served all 28 expected language files plus the six other checked resources. 44 frame checks covered both sites. WebKit GTK used separate landscape and portrait views. Edge and Firefox resized during the visit. The delivered HTML included a script with Cloudflare challenge markers. All three browsers reported blocked inline code. External script lists and page policy matched. The markers alone cannot establish its origin.
- **Limits.** These are browser checks at device sizes. We still need physical Safari and Android, separate real accounts and production concurrency evidence. No public posts, live identity checks, protocol activation, wallet requests or transfers were performed. Neither a website release nor the [separate local database tests](JOURNAL-WRITERS.md) can establish [independent recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).

For a repeatable build, start from the [exact commit](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/12d3c84c7956496b0806fa1eec9916318c928200) and follow [PLACE-TEST.md](PLACE-TEST.md). Keep the original dates with any results. A repeat of the browser checks covers the pages served at the time of your visit.

---

## Earlier release · Reading 17.4.1 · 27 December

[Developer guide](https://cawmmunity.codes/#changes) and [Journal](https://cawmmunity.tech/#changes) · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/8504cbfca8695bc3a5b8391503c22c3917ed0129/sites/common-room/first-light) · [Measurements](results/release.json) · [Night Gallery](../lanterns/README.md)

Both sites served the patched version on 27 December 2026. The first [release](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/d8e1620d84055bf64cfcfdc19b9c3db3e7871afc) went live as guide v44 and Journal v41. A WebKit visitor who confirmed Persian after decoding but before the next repaint could fetch the same translation twice. The [deterministic test](languages.test.mjs) reproduced two requests with the earlier reader and one after the fix. The patch changed the reader, version stamps and their generated bundles. It kept all 829 WebP files on each domain, the two Journal migrations and existing access settings.

| Public site | Version then | UTC | Hosted source | Rollback |
| --- | --- | --- | --- | --- |
| cawmmunity.codes | v45 | 22:51 | `b35f7452acc484a6dc98d6005193500e461a52b7` | v44 |
| cawmmunity.tech | v42 | 22:53 | `d92ed54ab3006329e18d421922f82c3fc5a7071f` | v41 |

These are hosted website changes. No protocol rules changed. The [archive exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) still needs independently obtained ordinary history and a witnessed recovery. Public Sepolia remains blocked. Practice balances are fictional. The website has no wallet connection or signing.

### Measurements

| Download with gzip | Guide | Journal |
| --- | ---: | ---: |
| Earlier language script | 554,838 bytes | 554,689 bytes |
| New language script | 50,695 bytes | 50,695 bytes |
| Additional Japanese file when selected | 14,342 bytes | 14,342 bytes |

These are observed response-body sizes for language files alone. Compression can vary. The report includes the uncompressed hashes and lengths of the 34 shared files. On each domain the canonical page showed the expected revision, script sources and page policy. The legacy peer URL returned a 308 to the correct other domain. The HTML changed in transit. Each response had one extra inline script with Cloudflare challenge markers. The browser policy blocked inline execution. Those strings alone cannot establish the script's provenance. The separate HTTPS check passed 15 responses, including the www redirects and a signed-out Journal read.

All 14 notice and language tests, 9 disposable database tests and 29 local response checks passed. Edge 159, Firefox 146 and Linux WebKit 26 each ran the local scenarios and visited both public domains signed out. English used 390 and 1440 pixel widths, draft Japanese 820, and draft Persian 360. On both sites the first download test required zero extra catalogs for English and exactly one for each other selection. WebKit used separate landscape contexts. A simulated screen cannot confirm a physical keyboard, a particular phone's browser controls or sign-in with a real provider account.

### What to check

* [Journal storage and reactions, #114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114). The website limit is **16 MiB per profile**, measured in bytes of active attachment and description JSON across all posts and replies. That includes base64, metadata and encoding overhead. A portrait has its own smaller, replaceable slot. The existing per-request and posting-rate limits still apply. Profiles above the limit retain their posts and can still publish text. Removing a post releases its media and clears its reactions. This bounds one profile, not the combined size of the database.
* The database tests use invented users. The original nine cases run in memory. The [two-writer checks](JOURNAL-WRITERS.md) use fresh, temporary SQLite files, one connection per writer. Try a pair of concurrent uploads with space for only one, a retry of the same request, a changed draft using the same ticket, and a reply to a removed parent. A profile cannot add a reaction to its own post. No historical posts or reactions are bulk edited.
* Photo revalidation is private. Each conditional request must find a live row before it can return 304. Removing a post must give 404 even with the old tag. Session and account responses remain uncached. A visitor can always retain a copy of public material.
* [First visit, #107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107). Check signed-out and signed-in states, the explicit second click to sign in, no replay of an action after sign-in, and a visible path to the practice wallet. Retry guidance for the account picker is a suggestion. Only the identity provider can determine eligibility.
* The main reader carries English and board search terms. A non-English choice loads one pinned same-origin translation. A missing file or a later choice must not overwrite the current selection. The board guides and interface translations are drafts. The test covers interface strings, not automatic translation of people's posts.

### A small first download

The default reader keeps the English messages and multilingual board search terms. Choosing another language requests a versioned JSON file on the current site. The request omits credentials and the referring URL. A server can still see a request for that language. No post, name or draft goes into it. The reader checks the file size, type, digest and structure before applying it. Each file is a complete set of interface messages. A failed switch leaves the previous choice in place. Press Escape to dismiss the picker.

The guide now allows same-origin language requests in its connection policy, including the copy of the guide on the Journal site. The prior destinations and script restrictions stay in force. The build checks this change, the 829 existing images per site, the worker contents, the pinned Journal source and both unchanged migrations. No account history, authentication tokens, database records or hosting credentials belong in this build.

### Reproduce

Check out the earlier release source at `8504cbfca8695bc3a5b8391503c22c3917ed0129` to reproduce the 27 December code, with LF endings, Node 24 and the [earlier public build requirements](../inputs/README.md). The browser exercise needs the Playwright JS package and the installed browser engines. To use an existing installation, set `CAW_PLAYWRIGHT` to the absolute path to its package directory. Leave `CAW_BROWSER` unset unless testing a particular executable of the selected engine. For the byte-for-byte release use its source commit, even after later evidence updates.

```sh
set -eu
umask 077
w=$(mktemp -d)
r=sites/common-room
f="$r/first-light"
revision=8504cbfca8695bc3a5b8391503c22c3917ed0129
node "$r/transport/reproduce.mjs" "$w/before"
node "$r/lanterns/build.mjs" "$w/before/pair" "$w/night" 54cef3a836741f0147a3e4913348fc06e13038d3
export CAW_BEFORE="$w/night"
node --test "$f/languages.test.mjs" "$f/notice.test.mjs"
node "$f/build.mjs" "$CAW_BEFORE" "$w/first" "$revision" 2026-12-27
export CAW_TECH="$w/first/cawmmunity.tech"
node --test --test-concurrency=1 "$f/journal.test.mjs" "$f/journal-isolates.test.mjs"
for engine in chromium webkit firefox; do
  node "$f/journey.mjs" local "$w/first" "$w/$engine" "$engine"
done
```

Use a new output directory each time. The build reads the pinned 17.3 files, restores the December 27 status notice, checks both published input digests and creates **offline placeholders**. Never publish the placeholders. The local browser check starts a loopback-only server with a disposable, in-memory database. It uses fictional profiles and verifies the two browser contexts, a second tab, reactions, cancellation, image posting, a reply, topic boundaries and sign-out. It does not exercise a live identity provider.

While the same revision is live, replace `local` with `codes` or `tech` and use a new output folder to compare each public site with the selected revision. The public check blocks non-GET traffic, sign-in, and requests outside that site. Captures of Journal conversations are limited to local fixtures. Browser sizes and engines are recorded separately from tests on real devices.

The test measures the four frame insets, the Explore control relative to its own illustration, the screen width and the default placement. Chromium and Firefox resize an open viewport and restore it. The Linux WebKit run opens separate portrait and landscape touch contexts. In GTK WebKit 26 mobile emulation, resizing an open window left even a blank page's CSS viewport one orientation behind. Its screenshot API also inserted an inline style, so that run checks the page without taking screenshots or broadening the policy. Physical Safari still needs its own check.

The switch test changes one word in a language asset without changing its shape or length. An expected WebKit network rejection is accepted only for the exact modified loopback URL during this one test. A page error, unhandled rejection or policy violation fails the check. A later missing translation leaves the previously confirmed choice in place. Repeated Persian reloads exercise the transition between the two writing directions.

After deployment, `node "$f/public-files.mjs" codes "$w/first" "$w/codes-live.json"` checks the canonical page, the exact permanent redirect from the peer alias and the 34 changed files on the guide. Repeat with `tech` and a fresh report filename. It records changes made in transit to the HTML separately from the file digest checks. Never use the live sites as a write-test target.

Run `node "$f/results.mjs" "$w/first" "$w/chromium" "$w/webkit" "$w/firefox"` to check that each run finished the full set of scenarios, used the intended revision and preserved the frame and guest checks. Add the output directories from the public runs to include them. An incomplete file, repeated run for the same browser and site, missing case or mixed revision fails. Hashes identify a particular run. Browser versions, timing, live posts and policy event counts can vary.

For the visit reports see [#107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8132615711) and [#114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114#issuecomment-8132385014). No live profile or database mutation was used to test these changes.

The storage and reaction rules are reversible website alpha choices. They do not settle any of the [open protocol decisions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/main/docs/ROADMAP.md). If your results differ, include the source revision, site, browser and the first failing step. Please leave out account details and private logs.
