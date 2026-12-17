# The Watch at Dusk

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

The public feed can be read with credentials omitted. The server ignores any ambient user on that path. Each new tab starts there. Entering the personal view requires an intentional sign-in on that tab, a short-lived return indication and live site authentication. The tab remembers the public profile number only as a mismatch check. The host is the sole authority. Neither that number nor the local preference can authorize a read, export or write. The app issues no authentication cookies. Personal feed requests carry a one-use correlation value. The client checks it to detect a stale response and sends no provider identity or account data in links.

The first profile visit after upgrading requires choosing sign-in again. Sign-out clears the current view, abandons outstanding requests and clears in-memory drafts before dispatching the platform’s own top-level sign-out. Other tabs listen for a change, including after returning from browser history. Reconnecting to the same verified account can restore a masked, unsent draft. A different account cannot resume it. Unsent drafts are memory-only. Site themes and explicitly saved public bookmarks are local browser preferences, visible to other people sharing that browser profile.

## Evidence and release boundary

On 17 December 2026 UTC, three fresh contexts per engine checked each of the public Journal, profile and board on Reading 13. All 27 application responses were private, no-store, and signed out with no self-profile. The [candidate browser tests](evidence/isolation.json) use two separate fictional users plus a guest. Twenty checks per engine and seven server cases passed in this run. WebKit is a browser engine test, not physical iPhone Safari.

These local results cannot establish third-party session revocation, unrelated physical-device behavior or an independent provider account test. Before public release, verify a new browser and a separate account cannot see another visitor's controls, that signing out invalidates the intended browser only, and that back navigation cannot redisplay a prior editor. Record only visible outcomes, never cookies, prompts with personal details, raw headers or visitor records. The owner-only preview has its own empty store and must never be routed to the public database. The production audience and both live deployments remain unchanged by this build.

## A page of the Journal

Each painting now owns its frame. The Explore seal returns to the lower right unless its reader has pinned it. A narrow, folding About panel makes room for the Journal, Boards and replies. The post or reply button opens the original editor in the Lantern dialog. Closing it preserves a draft for that profile and route in this page. A cached view stays masked until the same profile is confirmed. Sign-out clears drafts. The diamond records reading progress in tab memory only. A changed reply count marks a thread as new again. Public Whispers remain public and the message sketch cannot deliver anything.

Run the following against the same temporary worker as above. A standard Windows installation of Playwright with Chrome and Edge can also run the native desktop checks against a local build.

~~~sh
TEST_URL=http://127.0.0.1:31417 python3 "$d/bounds.py" "$NEW_GEOMETRY"
node "$d/windows.mjs" "$NEW_OUTPUT" "$NEW_WINDOWS" chrome msedge
~~~

The [session checks](evidence/isolation.json) cover 20 cases in each of Chromium, Firefox and WebKit. [Windows tests](evidence/windows.json) include 10 additional checks in each installed desktop browser. The [57 geometry checks](evidence/bounds.json) compare the displayed area, painting, frame, usable width and seal. On GTK, changing a simulated mobile viewport left the CSS layout at its previous width. The test rejects mismatched widths, checks fresh mobile pages in each orientation and tests live resizes separately on touch viewports. Only the local release worker saw fictional sign-ins. Native Safari, hardware rotation and two independent hosted accounts remain unverified. No production release is implied.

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
