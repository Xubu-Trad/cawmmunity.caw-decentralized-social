# Keep the original deadline when the clock changes

One local Firefox run showed a valid prompt. At the click the wall clock was 1,362 ms earlier than the time of the sign-in tap. Reading 16.1 dismissed it and sent zero requests to enter the account. A later successful run could hide that failure. In a second trace the clock changed before the site even consumed the return. The wall clock was 1,763 ms earlier while the browser measured 716 ms from the tap. A fix that only measured time after arrival passed the first 39 controlled checks and still missed this second case. It does not diagnose the separate report of automatic sign-in on another physical device.

## Decision

A missing, malformed, duplicate, mismatched, expired or already consumed return cannot open a prompt. Keep the five-minute deadline measured from the original tap. The one-use marker records the browser’s [time origin](https://developer.mozilla.org/en-US/docs/Web/API/Performance/timeOrigin) plus elapsed time at that tap, rounded down to whole milliseconds. At return, take the greater of the two ages from the browser clock and wall clock. Add [elapsed time in this document](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now) to that age and keep checking the wall clock too. Whichever clock reaches the deadline first wins. A browser timestamp in the future always fails. A wall correction backwards by at least the whole window also fails. A valid marker from an older open page still works under its original strict wall-clock rule.

The invitation still requires a visible top-level page, an open prompt, a trusted user action and an unchanged sign-out marker. The extra reading stays in the current tab and is removed with the marker before showing the prompt. A confirmed tab still needs a verified hosting identity and the current account check. The server, database, illustrations, styling and public guest behavior are unchanged. The guide carries the same client for compatibility.

## Local comparison

Use [the original local inputs](README.md#local-reproduction), fresh output directories, Node 24 and Python Playwright with Chromium, WebKit and Firefox. Never supply hosting credentials or a production database. The release builder reads all 306 pinned asset digests. It allows only each site's shared client script and two version labels to change.

~~~sh
s=sites/clear-light
node "$s/build.mjs" base15 original 269598db3915c4a3ae12e79e2d8f4f32befe12cc
node "$s/build.mjs" original arrival 49e7332144fea980f93c2a1ed4c06ce95894c1fc --arrival
node "$s/build.mjs" arrival candidate preview --timing
PAIR=candidate node --test "$s/isolation.test.mjs"
python3 "$s/timing.py" arrival before-clock
python3 "$s/timing.py" candidate after-clock
python3 "$s/accounts.py" candidate after-accounts
python3 "$s/other-browser.py" candidate phone-first
python3 "$s/arrival.py" candidate arrival-report.json
~~~

The [comparison](timing.py) changes only the clocks in disposable local pages. It uses the actual invitation and a fictional host. On the baseline it requires an ordinary success and two reproduced refusals with the clock correction before and after arrival. On the candidate all three succeed with exactly one entry request. The final millisecond remains valid. A prompt at the deadline on either clock, an invalid document clock, a link copied into another tab, a logout, a scripted click or a reload must send zero entry requests. The [account checks](account-browser.py) and [phone-first comparison](other-browser.py) run separately without clock overrides. The latter starts the other browser only after phone confirmation and opens the same address against the same server.

This evidence is scoped to browser engines and test identities. A physical device check with unrelated, consenting accounts remains open. Do not share credentials or personal data. The safe rollback target for this client change is [Reading 16.1](ARRIVAL-HOSTED.md) on each project with the existing database and bindings.

## After publication

Run the following commands only for an edition already published on both domains. Use a new folder for each run. `RELEASE` must point to the exact stamped local pair. Browser measurements use fresh visitors, desktop installations and emulated sizes. The rotation test also scrolls each open page.

~~~sh
node "$s/served.mjs" "$RELEASE" cawmmunity.codes guide.json
node "$s/served.mjs" "$RELEASE" cawmmunity.tech journal.json
node "$s/first-visit.mjs" "$RELEASE" fresh-profiles
node "$s/public-read.mjs" "$RELEASE" public chrome msedge iphoneSize ipadSize android
node "$s/orientation.mjs" "$RELEASE" rotations xubu vale
node "$s/paired-links.mjs" "$RELEASE" navigation.json chrome msedge
python3 "$s/public-visitor.py" "$RELEASE" visitors phone tablet landscape desktop
~~~

During a staggered release use `node "$s/public-read.mjs" "$RELEASE" guide-check --guide-only chrome iphoneSize` after publishing the guide, before switching the Journal. The verification script accepts a known hosting insertion at the end of an otherwise exact homepage. It records the number of inserted bytes separately. It does not make a trust decision about the hosting service.
