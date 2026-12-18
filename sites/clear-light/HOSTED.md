# What is on the two websites

On 18 December 2026, the [guide](https://cawmmunity.codes/) went live first at version **35**. The [community site](https://cawmmunity.tech/) followed at version **32**. Both identify [Reading 16 · In Clear Light · 269598db39](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/269598db3915c4a3ae12e79e2d8f4f32befe12cc/sites/clear-light). The [release record](evidence/release.json) includes the exact source revisions, publish times, checksums and active domains. No wallet or public protocol feature was activated.

The frame follows all four edges of the visible screen. Explore stays on the artwork. On wide screens a layer of shade follows the text, leaving the far side of the picture clear. The twelve illustration sets, custom themes, Plain reading modes and draft language labels remain available.

## What a visitor can see

Anyone can read public names, portraits, posts, replies and Whispers. A new page begins in public mode. Using a personal view requires a deliberate sign-in and choosing **Continue in this tab**. Reloading closes that view. Use **Sign out** on shared devices. Closing the view does not sign someone out of ChatGPT on another device.

On the older release, two new visitors without website profiles could both be represented by the number zero. In a controlled account switch in one browser, an old first-profile form wrote to the second fictional visitor’s account. With this release, **both the presence check and the save stopped with HTTP 409**. No write occurred. The original visitor could still save. The [comparison and browser checks](evidence/local.json) used an isolated local provider and invented identities.

**Real-device report open.** This same-browser finding cannot explain on its own what appeared on a second device. There was no public sign-in with real accounts during verification. No provider sessions were revoked. Never send login cookies, email addresses, screenshots of account details or draft text to a public issue.

## Production observations

* Both apex domains returned the expected version over HTTPS. Both www domains redirected to the correct apex with HTTP 308. The old inter-site HTML links also redirected to the right site. Both public audiences remained unchanged.
* The released discussion script and stylesheet matched the served bytes on both sites. The host added 1,114 bytes of challenge script to each observed HTML page. The surrounding bytes matched. Do not assume that a future response will have the same injection or byte count.
* Eighteen fresh visits across the two domains covered Windows Chrome and Edge, Linux WebKit and Firefox. The frame measurements at 128 positions stayed about 5 CSS pixels from each edge. Visitors opened Explore, selected The Old King and changed the display language to Japanese.
* Nine visits to the community site each checked the profile, Journal and Boards. Two additional regular browser profiles using normal HTTP caching opened the profile directly, reloaded it and followed the www link. All **33** API observations returned signed-out, private, no-store responses with a fresh request match, no self record and no personal controls. These requests checked guest behavior only.

Reproduce the [local checks](README.md#local-reproduction) separately. Only when the domains serve this version, use the following read-only checks from an isolated test system. Use new output directories. Keep test screenshots and browsing records local.

~~~sh
s=sites/clear-light
node "$s/public-read.mjs" "$RELEASE" public-windows chrome msedge iphoneSize ipadSize android
node "$s/first-visit.mjs" "$RELEASE" public-cache
python3 "$s/public-visitor.py" "$RELEASE" public-other phone tablet landscape desktop
~~~

The names of mobile test profiles describe browser dimensions. They do not identify physical phones. For on-device confirmation, leave one consenting test account active on one device. Open [Profile](https://cawmmunity.tech/#journal/profile) from a fresh browser on unrelated hardware without signing in. It should offer sign-in only. Stop if account controls appear. Otherwise use a second consenting account to verify independent deliberate entry, reload and sign-out. Keep observations to the version, browser family, screen orientation and whether controls appeared. No post, payment or profile edit is needed.

## Local regression coverage

The code corresponding to the published workers passed 11 handler checks and 34 simulated account checks per engine in Chromium, Firefox and WebKit. Earlier candidate attempts stalled at the first-profile interaction. Their successful diagnostic repeat and the final published-source run are separate from live guest checks. Chrome and Edge also covered regular profile separation, child tabs, drafts, GIFs, pictures, manual audio and video playback.

The local community display check passed 96 layouts across home, Journal, and Boards, including portrait, landscape and scroll. Both sites passed 48 enlarged-text observations at a 390-pixel viewport with a 32-pixel root font across English, Japanese, Persian and Spanish. The plain control was tested alongside illustrated mode. Native-language review, actual Safari, Android hardware and assistive technology checks are still open.

## Illustrated text and the layout change

[ahdmesh’s Reading 14 review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/95#issuecomment-7806061697) identified a sharp transition between 800 and 801 pixels and tested local shade. Both widths are now in the standard check. The [complete Reading 16 sample](evidence/readability.json) covers 768 layouts in Chromium 145.0.7632.6, using local copies of both published builds, 12 presets, four languages, and widths of 390, 795, 796, 800, 801, 1024, 1440 and 1920 CSS pixels.

A first comparison of Vale, Dream II and Ryoshi on both Reading 15 homepages, in all four languages at 1024 and 1440, flagged 37 of 48 layouts and 101 text runs. The same subset in the published-source run had zero flags. A separate early candidate still had a flagged label on the English Shiba guide at 1024. The final build extended the shading around the edge of the text.

* None of the **15,026** measured text runs was flagged. The 800 and 801 samples together covered 192 layouts. For Japanese Vale the minimum sampled ratios across measured text were 12.56 and 8.08 on the community site and 12.56 and 8.34 on the guide. The samples do not isolate the same single label as the original reviewer’s independent measurement.
* The [sampler](ink.py) compares opaque text color with the underlying rendered pixels at substantial glyph coverage. It flags any measured pixel below 4.5 for regular text or 3 for large text. Of the 768 layouts, 384 had at least one opacity or filter exclusion. This diagnostic is limited to the initial viewport and cannot assess every label, crop, state, background or assistive technology.
* The [coverage check](tally.py) requires exactly one observation per combination from the expected Workers and matching engine version. A missing width, mixed build or duplicate layout fails. A partial report cannot be counted as complete. Seven [tests](test_tally.py) exercise the summary logic.

Use the [build steps](README.md#local-reproduction) with the full published source revision in place of `preview`. Point `RELEASE` at that output. For a split run, pass the non-overlapping reports to the last command together.

~~~sh
s=sites/clear-light
python3 "$s/test_tally.py"
python3 "$s/ink.py" "$RELEASE" wide16.json --require-clear
python3 "$s/tally.py" "$RELEASE" wide16.json
# Optional earlier comparison. Expect flags and preserve the results.
python3 "$s/ink.py" base15 prior.json --presets vale hunter ryoshi --widths 1024 1440
~~~

## Recovery

The prior public references are [Reading 15](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/dca612b60d669a2df8c2e0dcef2e405f3eacc25d/sites/outer-frame), guide 34 and Journal 31. A full rollback of the Journal would reintroduce the first-profile issue. Keep both current client and server guards and restore only the needed presentation if reverting the frame or styles. Preserve the existing Journal binding, data, media and audience. Recheck both domains and any older open tabs independently.
