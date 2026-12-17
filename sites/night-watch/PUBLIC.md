# Reading 14 on the public websites

On **17 December 2026 UTC** the existing [developer guide](https://cawmmunity.codes/) and [Journal](https://cawmmunity.tech/) published [The Watch at Dusk](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/148703b922ededec378366c3839ecdc76b05b77a/sites/night-watch). The release kept the original public audiences, domain names, Journal database binding and migrations. The separate owner preview played no part in serving public data. Signing, wallets, payments, private messages and the public protocol remain off.

| Public destination | Version | UTC | Site source | SHA-256 of Worker |
| --- | --- | --- | --- | --- |
| cawmmunity.codes | 33 | 08:26:30 | `a72ee9ddb88ed5cb34784338df94a548b33e6a2d` | `e3771197de55e1d406bef27423ec9ee50ccdb99f6f027dd875b37e02d241e001` |
| cawmmunity.tech | 30 | 08:26:50 | `a00e974a6ae3215a6fa25e852d8f25165b280c96` | `e431904863493a93a220866e07d940258433a57802ec0d534d66c9a6a601ab95` |

A Site source revision identifies its own package. The GitHub revision identifies the builder. The paired public file list has SHA-256 `f44ce325024315ba0f00865cee273a7dfafaebe8308f92ca0ed7d06409f955c9`, with 153 files on each domain. Both apex URLs returned HTTP 200 and the matching release stamp. Both www hosts redirected once to the matching apex and preserved the Ryoshi selection. All four hosts had active certificates.

## What a visitor can check

[Explore the new painting](https://cawmmunity.tech/?theme=ryoshi), open the seal menu, select a language or visit the [Journal](https://cawmmunity.tech/#journal). Posts and replies remain public, including Whispers. The profile page invites a guest to sign in. Sign-in is a separate choice on each new tab.

The [signed-out record](evidence/public-reading14.json) covers ten independent, empty browser contexts on the two actual public domains. Chromium ran at 1440 and 412 px, WebKit at 390 and 820 px and Firefox at 1280 px. All ten matched the version, opened Explore, selected Dream II once, switched to The Old King and Ryoshi, and changed to draft Japanese. All 50 recorded placements passed. All 15 application reads across profile, Journal and board routes returned signed-out responses with no self-profile and private, no-store caching. No profile edits, posts, credential handling or account sign-ins were part of that check.

For a repeat during this edition, use Python Playwright with its installed browser engines. Set the optional browser variables documented in the [guide](README.md). Use a fresh directory kept outside the repository. Screenshots of public pages are local review material. The test requires the matching version.

~~~sh
python3 sites/night-watch/public14.py "$NEW_EVIDENCE" codes tech
~~~

## Separate offline evidence

The same release files ran in desktop [Chrome and Edge](evidence/installed-layout.json) with all twelve presets, two language selections and both sites, for 96 combinations. The [interaction tests](evidence/windows-pinned.json) passed 19 checks in each browser. The [simultaneous run](evidence/parallel-pinned.json) passed ten checks including independent regular and private profiles, account changes and returning after sign-out. Those tests use fictional identities with a temporary local database. They cannot prove real account isolation, device revocation or hosted recovery.

~~~sh
node sites/night-watch/installed.mjs "$NEW_OUTPUT" "$NEW_EVIDENCE" chrome msedge
~~~

Independent, consenting provider accounts on unrelated physical devices, native Safari, Android, assistive technology and native translation reviews remain open. Anyone unexpectedly seeing a personal editor on a fresh device should stop before changing anything. Share only the version, device type and visible controls. Never share credentials, private screenshots or session details.

## Recovery

Guide v32 (`367fa98bc490bc3ac16823ea2951271a536517ad`) and Journal v29 (`a3a0ae08539cf5d19b4c0721a2358541d222e4f0`) are the immediate predecessors. Keep the v30 media reader and intentional personal-view controls if reverting presentation. The former Journal Worker can label mixed content as a JPEG. Do not roll it back over new records. Preserve the database, existing author identities and both language-link formats. A previously opened tab may keep an older handler until reloaded. Preserve unsent text before any reload. No production restore took place.
