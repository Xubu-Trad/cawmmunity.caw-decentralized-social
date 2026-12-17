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

On 17 December 2026 UTC, three fresh contexts per engine checked each of the public Journal, profile and board on Reading 13. All 27 application responses were private, no-store, and signed out with no self-profile. The [candidate browser tests](evidence/isolation.json) use two separate fictional users plus a guest. Nineteen checks per engine and seven server cases passed in this run. WebKit is a browser engine test, not physical iPhone Safari.

These local results cannot establish third-party session revocation, unrelated physical-device behavior or an independent provider account test. Before public release, verify a new browser and a separate account cannot see another visitor's controls, that signing out invalidates the intended browser only, and that back navigation cannot redisplay a prior editor. Record only visible outcomes, never cookies, prompts with personal details, raw headers or visitor records. The owner-only preview has its own empty store and must never be routed to the public database. The production audience and both live deployments remain unchanged by this build.
