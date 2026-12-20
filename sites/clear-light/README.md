# Reading 16 · In Clear Light

A website change for both public readers. No wallet connections, signing, protocol changes, database replacements or new login providers.

[Reading 16.3 live on both domains](PUBLIC-163.md) · [Local results](TESTED.md) · [Recover from an interrupted page](START.md) · [Japanese 800/801 px regression](LABEL.md) · [Reading 16.2 timing checks](TIMING.md) · [Reading 16.1 on both sites](ARRIVAL-HOSTED.md) · [Reading 16 and the account boundary](HOSTED.md)

## What changed

The Journal remains public until someone chooses sign-in in the current document, returns through the host and accepts the local invitation. Regular public requests omit credentials and the Worker ignores any host identity for that route. A reload, a second browser, a copied link or a child tab cannot restore an editor from browser storage.

Two people without a Journal profile both had viewer number zero. A provider account change while editing a first profile could therefore leave that form valid for the wrong newcomer. Each deliberate entry now gets a freshly randomized account comparison in response headers. It lives only in that document’s memory. Every subsequent personal operation must still carry a verified hosting identity, and the Worker checks that identity against the comparison before querying the database. The comparison alone confers no access. It is neither a session nor an independently authenticated device credential. Personal views from earlier website versions must reopen. There is no new cookie, account store or change to existing profile data.

The two-person demonstration uses a local, fictional provider and an empty SQLite database. It models a provider switch on the same browser. It cannot determine what account a real second phone was using, prove isolation within the upstream provider, revoke provider sessions on other devices or establish that another visitor received an active session. Test with separate, consenting account owners on separate hardware before closing that report. Do not send credentials, screenshots containing account details or personal records to reviewers.

The homepage shade follows the text column above 800 CSS pixels. It falls away over the landscape. The full-display frame, lower-right Explore control, artwork, 12 presets, draft translation labels and plain reading modes remain. An opaque text sample over the rendered scene is one measurement. Filtered, gradient, transparent and unsampled text, different crops, hardware rendering and full assistive technology review remain separate.

## Local reproduction

Use Node 24 and isolated output directories. Start with the exact [Reading 15 pair](../outer-frame/) or the matching unmodified hosted source checkouts. No visitor database, live secrets or project identifiers are needed in the output. The baseline reader checks both earlier Worker hashes and the shared inventory of 306 files. The builder checks every input again and looks for all assets in the final Workers. Pass the exact source revision for a release stamp, or `preview` locally.

~~~sh
s=sites/clear-light
node "$s/baseline.mjs" "$GUIDE15" "$JOURNAL15" base15
node "$s/build.mjs" base15 candidate preview
node "$s/switch.mjs" base15 15
node "$s/switch.mjs" candidate 16
PAIR=candidate node --test "$s/isolation.test.mjs"
node "$s/preview.mjs" candidate 0 tech
~~~

The server prints a disposable 127.0.0.1 address. Use `codes` for the other site. Only this local test adapter can present fictional users. It is not included in the released sites.

Using Python Playwright with Chromium, Firefox and WebKit installed, plus Pillow and NumPy for the text sampler, run

~~~sh
python3 "$s/accounts.py" candidate browser-results
python3 "$s/ink.py" candidate wide.json --require-clear
python3 "$s/tally.py" candidate wide.json
python3 "$s/ink.py" candidate enlarged.json --large
# Set TEST_URL to the running tech preview URL above.
TEST_URL="$TEST_URL" python3 "$s/bounds.py" frame-results
~~~

For Windows with Node Playwright, Chrome and Edge, run

~~~sh
node "$s/separate.mjs" candidate regular-profiles
node "$s/fresh.mjs" candidate tab-results
node "$s/windows.mjs" candidate discussion-results chrome msedge
node "$s/comparison.mjs" base15 candidate comparison
~~~

The optional `CAW_SAMPLES` directory supplies the small fictional test fixtures music.mp3, mist.gif, sea.mp4 and tower.jpg. The GIF should decode to 160 pixels wide. Avoid personal media. Browser logs, account checks and screenshots involving local people stay local. Only the release assets, existing migrations and Journal handler belong in hosting. For a **published** revision only, `node "$s/public-read.mjs" "$RELEASE" fresh-results chrome msedge iphoneSize ipadSize android` checks the two real domains in clean contexts. It uses GET requests and never signs in or takes pictures of posts.
