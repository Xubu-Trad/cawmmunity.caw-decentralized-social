# Keep the original deadline when the clock changes

One local Firefox run showed a valid prompt. At the click the wall clock was 1,362 ms earlier than the time of the sign-in tap. Reading 16.1 dismissed it and sent zero requests to enter the account. A later successful run could hide that failure. In a second trace the clock changed before the site even consumed the return. The wall clock was 1,763 ms earlier while the browser measured 716 ms from the tap. A fix that only measured time after arrival passed the first 39 controlled checks and still missed this second case. A later run in Chromium measured 559 ms on the wall clock while browser time between documents moved back by 1,919 ms. Assuming the browser reading alone must increase across a navigation also refused a valid return. Neither finding diagnoses an unexpected login on another physical device.

## Decision

A missing, malformed, duplicate, mismatched, expired or already consumed return cannot open a prompt. Keep the five-minute deadline measured from the original tap. Use one non-identifying timestamp in the one-use marker. At departure, take the earlier of the wall clock and the browser’s [time origin](https://developer.mozilla.org/en-US/docs/Web/API/Performance/timeOrigin) plus elapsed time. At return take the later one. The resulting interval is at least as long as either clock suggests. This lets either clock correct itself without giving back time on the other. A timestamp ahead of both clocks, a gap between clocks of five minutes or more, and an invalid reading all fail closed.

After arrival also count [time elapsed in this document](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now) from the already established age. Expire at the first deadline. A marker from the preceding public edition still has to pass its original wall-clock check on arrival.

The invitation still requires a visible top-level page, an open prompt, a trusted user action and an unchanged sign-out marker. The current tab removes the marker before showing the prompt. A confirmed tab still needs a verified hosting identity and the current account check. The server, database, illustrations and public guest behavior are unchanged. Added styles affect only the new retry notice. The guide carries the same client for compatibility.

## If both clocks move backwards

A WebKit trial reached the correct marker and sign-out state, with the two readings 2,300 and 2,301 ms earlier than the original tap. The site stayed public. If both clocks make the original deadline unverifiable, preserving that refusal is important. A visitor now sees a localized choice to stay a guest or start over. A return that times out while the invitation is open has the same options. No wait or action can turn the old request into an authenticated read. The new trip needs another sign-in tap, a fresh return and an explicit confirmation. Copied URLs, a stale sign-out marker or a malformed return cannot trigger account access.

The [retry test](retry.py) changes only disposable page clocks. It checks real keyboard cancellation, tapping the public option, signing out in another tab, scripted clicks and a second intentional sign-in with exactly one entry read. The default run exercises 29 draft message variants in Chromium and repeats key scenarios on WebKit and Firefox. It measures control spacing, tab focus, direction and fit, including 320 px Plain Light and right-to-left Plain Dark.

## Local comparison

Use [the original local inputs](README.md#local-reproduction), fresh output directories, Node 24 and Python Playwright with Chromium, WebKit and Firefox. Never supply hosting credentials or a production database. The release builder reads all 306 pinned asset digests. It allows only each site's shared client script, the scoped retry stylesheet addition and two version labels to change.

~~~sh
s=sites/clear-light
node "$s/build.mjs" base15 original 269598db3915c4a3ae12e79e2d8f4f32befe12cc
node "$s/build.mjs" original arrival 49e7332144fea980f93c2a1ed4c06ce95894c1fc --arrival
node "$s/build.mjs" arrival candidate preview --timing
PAIR=candidate node --test "$s/isolation.test.mjs" "$s/time.test.mjs"
python3 "$s/timing.py" arrival before-clock
python3 "$s/timing.py" candidate after-clock
python3 "$s/retry.py" candidate retry-report.json
python3 "$s/accounts.py" candidate after-accounts
python3 "$s/other-browser.py" candidate phone-first
python3 "$s/arrival.py" candidate arrival-report.json
~~~

The [deadline checks](time.test.mjs) pin the full client digest, check the two website copies for equality, and exercise the actual invitation logic across 108 combinations of the two time estimates. They also cover sign-out while a prompt is waiting, invalid and duplicate markers, and a rejected storage operation. They run entirely offline.

The [comparison](timing.py) changes only the clocks in disposable local pages. It uses the actual invitation and a fictional host. On the baseline it requires an ordinary success and two reproduced refusals with the clock correction before and after arrival. On the candidate all three succeed with exactly one entry request. The final millisecond remains valid. A prompt at the deadline on either clock, an invalid document clock, a link copied into another tab, a logout, a scripted click or a reload must send zero entry requests. The [account checks](account-browser.py) and [phone-first comparison](other-browser.py) run separately without clock overrides. The latter starts the other browser only after phone confirmation and opens the same address against the same server.

This evidence is scoped to browser engines and test identities. A physical device check with unrelated, consenting accounts remains open. Do not share credentials or personal data. The safe rollback target for this client change is [Reading 16.1](ARRIVAL-HOSTED.md) on each project with the existing database and bindings.

## Pin the pair

When the exact source revision is available, repeat the build in a fresh output directory with that 40-character revision in place of the preview label. Check the asset sets, the appended CSS, the shared client digest, the two Worker digests, each database migration, the Journal handler, the existing bindings and the unchanged build tooling. The preview and the pinned pair must differ only in the two stamp locations on each site.

~~~sh
node "$s/build.mjs" arrival pinned "$REVISION" --timing
python3 "$s/verify-pair.py" arrival candidate pinned pair-check.json
~~~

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
