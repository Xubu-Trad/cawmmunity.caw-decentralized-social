# Reading 17.4.12 · Choose by name

30 December 2026 UTC · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/d8d0811d7addefde7c7160d5cca3baa75357598f/sites/common-room/first-light) · [Release record](reading-17412.json)

Open **Theme → Presets**. The native list includes all 19 illustrated presets from the main and additional galleries. Browsing the list leaves the saved design and current page alone. Close to cancel or choose **Save & apply** to switch. A saved design has a separate label even when its base or name matches a preset. The original illustrated tiles still work.

| Public domain | Published version | Previous version | Worker bytes |
| --- | --- | --- | --- |
| [Guide](https://cawmmunity.codes/) | 56 | 55 | 33,179,241 |
| [Journal](https://cawmmunity.tech/) | 52 | 51 | 33,296,249 |

Both sites retained public access, all artwork and the existing deployment bindings. The four public file changes per project were the two HTML pages, first-light.css and i-tools.js. The generated workers changed. The Journal handler, migrations and authentication logic did not. No new image data, third-party service or client storage key was needed.

## Checks

* All 97 tests passed on the final local run. Earlier attempts stopped on a Windows permission error and memory pressure. The 14 simulated competing Journal writes also passed as a separate suite. The local transport check returned 29 responses with zero issues.
* Eight local and eight signed-out public cases used desktop Edge at 390 × 844 and 1440 × 900 in English, 820 × 1180 in Japanese and 360 × 780 in Persian. Check cancellation, keyboard apply, direction, control size, no overflow and both an extra theme and The Old King loading the corresponding banner. The local-only test also saved a fictional design with markup in its name and checked it appeared as text. The public test never created a profile or posted.
* The first 390 px Journal visit failed the geometry assertion while the custom domain and its hosting address were serving different releases. The cause is unconfirmed. The same check passed on two complete reruns without source changes. The release record includes the initial split and first successful matrix.
* By 20:01:48 UTC both public domains and hosting addresses returned HTTP 200 and matched the built homepages after excluding the additional challenge script. Public styles and scripts matched byte for byte. The companion pages redirected to the other domain with HTTP 308. Physical Safari and real account flows were not tested. Translations remain preliminary.

To repeat, use the [source revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/d8d0811d7addefde7c7160d5cca3baa75357598f/sites/common-room/first-light) and the existing paired build prerequisites. Set CAW_BEFORE and CAW_TECH as in the release tests and use a fresh output directory for each visit.

```sh
node --test --test-concurrency=1 --test-timeout=90000 *.test.mjs
node journey.mjs local "$PAIR" "$NEW_LOCAL" chromium compass
node journey.mjs codes "$PAIR" "$NEW_GUIDE" chromium compass
node journey.mjs tech "$PAIR" "$NEW_JOURNAL" chromium compass
```

Website checks do not establish archive custody, a starting reference, a witnessed recovery or consent to release the protocol. The [coordination hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is unchanged.
