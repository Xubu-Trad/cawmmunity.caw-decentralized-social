# The Watch at Dusk

[Reading 14 is public](PUBLIC.md) on the [Journal](https://cawmmunity.tech/) and [developer guide](https://cawmmunity.codes/). The release record distinguishes public guest checks from tests with fictional accounts.

## Build the pair

Use Node 24 and the unmodified [Reading 13 revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/bd8bc4cb70731affcc27ab817d36809801ae5440/sites/crystal-seal). Follow its builder with the paired Reading 7 input and revision bd8bc4cb70731affcc27ab817d36809801ae5440. This stage checks the complete Reading 13 release manifest, every preview file and the original database migrations before compiling the actual Workers.

~~~sh
d=sites/night-watch
node "$d/build.mjs" "$READING13" "$NEW_OUTPUT" "$(git rev-parse HEAD)"
node --test "$d/isolation.test.mjs"
node "$d/preview.mjs" "$NEW_OUTPUT" 31417
~~~

In a second terminal with Python Playwright and its three browsers installed, run the following against that loopback origin. The optional environment variables CAW_WEBKIT_BIN, CAW_FIREFOX_BIN and CAW_CHROMIUM_BIN select installed executables. The local launcher provides invented identities and a disposable SQLite database. No browser sign-in service is contacted. Only the compiled Worker, hosting manifest and two original schema files belong in the deployment. Never upload the launcher as a Worker.

~~~sh
TEST_URL=http://127.0.0.1:31417 python3 "$d/isolation.py" "$NEW_EVIDENCE"
~~~

## Reading as a visitor

The public feed can be read with credentials omitted. The server ignores any ambient user on that path. An independently opened tab starts there. Entering the personal view requires an intentional sign-in on that tab, a short-lived return indication and live site authentication. The tab remembers the public profile number only as a mismatch check. The host is the sole authority. Neither that number nor the local preference can authorize a read, export or write. The app issues no authentication cookies. Personal feed requests carry a one-use correlation value. The client checks it to detect a stale response and sends no provider identity or account data in links.

The first profile visit after upgrading requires choosing sign-in again. Sign-out clears the current view, abandons outstanding requests and clears in-memory drafts before dispatching the platform’s own top-level sign-out. Other tabs listen for a change, including after returning from browser history. Reconnecting to the same verified account can restore a masked, unsent draft. A different account cannot resume it. Unsent drafts are memory-only. Site themes and explicitly saved public bookmarks are local browser preferences, visible to other people sharing that browser profile.

## Evidence and release boundary

On 17 December 2026 UTC, three fresh contexts per engine checked each of the public Journal, profile and board on Reading 13. All 27 application responses were private, no-store, and signed out with no self-profile. The [candidate browser tests](evidence/isolation.json) use two separate fictional users plus a guest. Twenty-three checks per engine and seven server cases passed in this run. WebKit here runs on Linux. It does not cover physical iPhone Safari.

These local results cannot establish third-party session revocation, unrelated physical-device behavior or an independent provider account test. The following independent check remains open. Verify a new browser and a separate account cannot see another visitor's controls, that signing out invalidates the intended browser only, and that back navigation cannot redisplay a prior editor. Record only visible outcomes, never cookies, prompts with personal details, raw headers or visitor records. The owner-only preview has its own empty store and must never be routed to the public database. The build command alone has no hosting effects. See the [public release record](PUBLIC.md) for the subsequent deployments.

## A page of the Journal

Each painting now owns its frame. The Explore seal returns to the lower right unless its reader has pinned it. A narrow, folding About panel makes room for the Journal, Boards and replies. The post or reply button opens the original editor in the Lantern dialog. Closing it preserves a draft for that profile and route in this page. A cached view stays masked until the same profile is confirmed. Sign-out clears drafts. The diamond records reading progress in tab memory only. A changed reply count marks a thread as new again. Public Whispers remain public and the message sketch cannot deliver anything.

Run the following against the same temporary worker as above. A standard Windows installation of Playwright with Chrome and Edge can also run the native desktop checks against a local build.

~~~sh
TEST_URL=http://127.0.0.1:31417 python3 "$d/bounds.py" "$NEW_GEOMETRY"
node "$d/windows.mjs" "$NEW_OUTPUT" "$NEW_WINDOWS" chrome msedge
~~~

The [session checks](evidence/isolation.json) include a slow and a canceled native redirect. A previous 200 ms timer started a feed read in the tab while it was leaving. The new code clears the page synchronously and leaves a public refresh button if navigation is interrupted. The button makes no claim about whether the host has signed out. The [Windows tests](evidence/windows.json) passed 19 checks each in clean Chrome 158 and Edge 159 contexts. [Simultaneous profiles](evidence/separate.json) added ten checks on one Windows machine with two regular, disposable browser profiles and a separate private window. Two invented people kept separate editors. A third saw no personal controls. Returning through history stayed public after sign-out. When both deliberately chose the same fictional identity, one could still sign out without changing the other. The [57 geometry checks](evidence/bounds.json) compare the displayed area, painting, frame, usable width and seal. On GTK, changing a simulated mobile viewport left the CSS layout at its previous width. The test rejects mismatched widths, checks fresh mobile pages in each orientation and tests live resizes separately on touch viewports. Only the local release worker saw fictional sign-ins. Native Safari, hardware rotation and two independent hosted accounts remain unverified. No production release is implied.

## Designing a reading room

Choose any of twelve paintings in one tap, including A Hunter’s Dream II. In the theme maker, use a preset or an empty canvas, change the color or transparency of the panels, then name the result. The sample shows the text contrast on the selected base. The reader can keep the background even when text needs to shift to stay legible. Translucent samples are estimates over the selected paper. Check the result over illustrations too. Restore one value or a whole preset. A copy is independent. Up to eight custom designs live only in this browser. Uploaded covers never enter the Journal.

The new Ryoshi pictures are interpretations of a creator's absence. The [landing](art/ryoshi-lake.webp) has an abandoned straw hat and a crow, the [desk](art/ryoshi-desk.webp) looks onto a rain-soaked courtyard and the [shrine](art/ryoshi-shrine.webp) holds the community's wooden tablets. Three original AI-assisted paintings were made for the site, with no source game artwork or depiction of an identifiable person. The builder verifies each encoded asset and verifies every file again inside both release workers.

The old plain views reset the appearance of nearly every descendant of the page. The new ink and paper rules retain heading levels, clear reading controls and a distinct discussion column. Both plain editions keep the current illustration preference for the return to art mode. A small sun or half moon toggles paper without returning to illustrations. Translations are preliminary.

Run each site in its own temporary directory with an empty local store. This example assumes the same build and Playwright setup as above.

~~~sh
node "$d/preview.mjs" "$NEW_OUTPUT" 31418 codes
# Run in a second terminal with the two local servers running.
TEST_URL=http://127.0.0.1:31417 python3 "$d/themes.py" "$TECH_PROOFS"
TEST_URL=http://127.0.0.1:31418 python3 "$d/themes.py" "$GUIDE_PROOFS"
~~~

See the [public site checks](evidence/themes-tech.json) and [guide checks](evidence/themes-codes.json). These are compiled builds on loopback. A test with a blank design exposed a base-selection reset on reopening. The test now checks all three of the preserved name, color and base before saving and checking again after reload.

## Publishing media in a discussion

Click **Create a post** on a signed-in profile, or draft first as a guest. The reply editor follows the same limits. A preview or a canceled draft sends no attachment to the shared store. Whispers are public. Share only content you can make public.

- Up to four files and 896 KiB combined, calculated on the final bytes. Existing photos keep their original IDs and URLs. No change to the schema or an on-chain transaction.
- Local photos are resized to JPEG. The GIF parser bounds the number and area of frames. Short audio from a format the reader can decode is mixed to 22,050 Hz mono PCM for up to 20 seconds. Video is a restricted, non-fragmented MP4 with H.264 and optional AAC. GIFs and video are at most 30 seconds. Playback depends on local codecs.
- A raw CIDv1 identifies one exact file. The host stores the attachments on an accepted post. It does not pin anything to IPFS. To refer to a separately stored copy, use `ipfs://<raw CID>#wav`, `#jpg`, `#gif` or `#mp4`. A reader can provide their own file or explicitly request that block from ipfs.io. The latter reveals network information and the ID to that gateway. The reader checks the content and identifier before presenting it.
- Link cards use the supplied URL. No page scraping or third-party HTML. Mentions and tags navigate with local controls. The renderer creates text nodes and selected formatting elements. A quote includes a link to its source. ReCAWs remain website reactions. There is no automatic sound or outside widget execution.

The local test uses FFmpeg to generate a color pattern and a short tone, a simulated response for the gateway, two fictional authors and a visitor. Use fresh output directories and a new loopback process for each test. The files under `evidence` record bounded local results only.

~~~sh
d=sites/night-watch
export CAW_SAMPLES="$NEW_FIXTURES"
bash "$d/media-samples.sh" "$CAW_SAMPLES"
READING_PAIR="$NEW_OUTPUT" node --test "$d/isolation.test.mjs" "$d/media.test.mjs" "$d/inventory.test.mjs"
TEST_URL=http://127.0.0.1:31417 python3 "$d/media-browsers.py" "$NEW_MEDIA" "$CAW_SAMPLES"
TEST_URL=http://127.0.0.1:31417 python3 "$d/tour.py" "$NEW_SCREENS"
node "$d/separate.mjs" "$NEW_OUTPUT" "$NEW_PROFILES"
~~~

The [discussion walkthrough](evidence/walk.json) records 13 checks at each of three widths. [Media playback and recovery](evidence/media-browsers.json) cover 54 checks per engine. Use the Node Playwright package and installed Chrome and Edge for [separate profiles](separate.mjs). They run together in new temporary directories with no connection to the hosted Journal or the operator's normal browsers. The fresh-profile and Worker transition checks use [148703b](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/148703b922ededec378366c3839ecdc76b05b77a). The three-engine and earlier Windows runs use [ed79484](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/ed79484ef781a8f51bc31355a482bfecaff73280), before the compatibility change to the older client's feed response.

## Japanese reading and enlarged text

The draft [Japanese edits](reading-ja.json) identify the Journal explicitly, distinguish the twelve release checks from public testing and distinguish the website profile from the account linked to the username. They address reports on [#84](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/84#issuecomment-7796373182) and [#91](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/91#issuecomment-7797163233). The language name and draft marker now share a single flexible control. Each of the 29 selections includes 48 new reading and media labels. Native review remains open.

The [website](evidence/text-scale-tech.json) and [guide](evidence/text-scale-codes.json) each cover sixty header and document layout checks with a doubled root font size in Chromium, Firefox and WebKit. Both sets cover English, Japanese, Spanish, Persian and Arabic. This is a CSS approximation. Native text sizing, VoiceOver, real iPad rotation and hosted session verification remain separate.

~~~sh
TEST_URL=http://127.0.0.1:31417 python3 "$d/text-scale.py" "$NEW_TEXT_TECH"
TEST_URL=http://127.0.0.1:31418 python3 "$d/text-scale.py" "$NEW_TEXT_GUIDE"
~~~

The [builder](build.mjs) compiles the changes into each actual Worker. The [inventory tests](inventory.test.mjs) recalculate file counts, uncompressed bytes and SHA-256 sums from each website and compare them against the pair. Use `preview/SHA256SUMS.cawmmunity.tech` or `preview/SHA256SUMS.cawmmunity.codes` for a single website. The file `preview/SHA256SUMS` contains the union. Never substitute the paired hash for a site-specific one.

## A reader who left the previous edition open

An older Journal renders every returned caption as an inline JPEG, even when the new edition would wait for a deliberate play action. An older tab now receives its post text and only the consecutive JPEG captions before the first clip. Later images keep their original positions for current readers. Filtering out a clip and shifting the remaining indices could make an image request point to a recording. Reload the sending page to see the full mixed gallery. Save any unsent draft first. A fresh sign-in is required before posting from the current edition.

[Run both Workers](continuity.test.mjs) with synthetic names in **one disposable in-memory database** created from the older migration files. The [test adapter](example-db.mjs) is also used by the loopback preview. With the sample clips and the two local release roots defined above, run

~~~sh
READING13="$READING13" READING_PAIR="$NEW_OUTPUT" CAW_SAMPLES="$CAW_SAMPLES" \
  node --test "$d/continuity.test.mjs" "$d/inventory.test.mjs" "$d/isolation.test.mjs" "$d/media.test.mjs"
~~~

On 17 December 2026 UTC, Node 24 reported 22 passes including nested tests. The exercise checked two original profile exports, a portrait, an old image, a reply, a follow, a like, a reCAW and a new photo–sound–photo reply. A fresh Worker module read the existing test database, repeated the same submission without duplicating it and removed a test reply while preserving the other author's export. This is a code restart in one process. A hosted restore and separate signed-in browsers require their own evidence.

**Rollback boundary.** Preserve the live records, identities, schema and moderation choices. Restore a previously verified media-aware and session-aware service with a compatible presentation. After mixed attachments exist, the pre-media Worker can mislabel a clip as JPEG. Do not restore that Worker over current records or replace the database to reverse a presentation change. Keep the published media-aware version as the recovery target for subsequent changes.

## Twelve paintings, two languages and ten viewports

[Journal site](evidence/matrix-tech.json) and [guide](evidence/matrix-codes.json) each passed 240 combinations on 17 December 2026 UTC. The tested pair was built from [148703b](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/148703b922ededec378366c3839ecdc76b05b77a/sites/night-watch). Its combined public file list digest was `f44ce325024315ba0f00865cee273a7dfafaebe8308f92ca0ed7d06409f955c9`. These are compiled previews served over loopback.

| Engine | Viewports in CSS pixels |
| --- | --- |
| Chromium | 412 × 915, 915 × 412, 1440 × 900 |
| WebKit | 390 × 844, 844 × 390, 820 × 1180, 1180 × 820 |
| Firefox | 768 × 1024, 1024 × 768, 1280 × 800 |

The [test](matrix.py) uses the actual theme menu and switches from English to draft Japanese. It verifies which image decoded, the selected theme, the language, the position of all four frame edges, the default Explore button, top controls and horizontal fit. Every size gets a fresh browser context. This complements the earlier resize checks. Hardware rotation, phone keyboards, iPhone and iPad Safari and Android Chrome still need separate runs.

Start the two disposable previews described above. Use new output directories for each run.

~~~sh
TEST_URL=http://127.0.0.1:31417 python3 "$d/matrix.py" "$TECH_MATRIX"
TEST_URL=http://127.0.0.1:31418 python3 "$d/matrix.py" "$GUIDE_MATRIX"
~~~
