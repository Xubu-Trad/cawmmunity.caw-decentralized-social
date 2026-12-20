# The Common Room · Reading 17.2

[Open the Journal](https://cawmmunity.tech/#journal) · [Explore the Boards](https://cawmmunity.tech/#boards) · [Try the wallet](https://cawmmunity.tech/#wallet) · [Developer guide](https://cawmmunity.codes/) · [Rebuild from public files](inputs/README.md)

The public site is a hosted social alpha. A website name does not reserve a username NFT. Journal posts, replies, pictures and Whispers are public. The practice feed is separate. Balances and practice names exist only in that page until you export the actions. The public protocol, external wallets, real funds, signing and private messages stay off.

**20 December 2026 · [Reading 17.2 is live](display/README.md).** The [HTTPS update](transport/README.md) runs on [guide version 41](https://cawmmunity.codes/) and [Journal version 38](https://cawmmunity.tech/). Both carry the same public files from [source c8680c268f](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/c8680c268fe2c6562e7b6a8a308215d4130dc882/sites/common-room/display). The frame follows the screen when you turn a tablet, including when the browser delays animation. [Public checks](display/public-172.json) · [Rebuild both sites](display/README.md#repeat-from-a-clean-checkout) · [Compare the previous release](reading/README.md).

**Why verify the public files?** The scripts and styles we checked matched. In the raw homepage responses we saw [one extra browser challenge](display/README.md#public-delivery-has-an-important-limit). The browser policy remained in force. Rebuild from a revision you trust for independent checks. No public protocol or signing has been enabled.

## What people can try

* Pick a language on arrival. Both sites remember the selection. The language picker labels preliminary translations. Turn automatic public reading on or off at any time. The reader handles 38 short phrases per language offline and offers on-device translation for other posts and replies when supported. It keeps the original available, waits for permission to download a pack and leaves unknown text alone. It sends no text to a translation server. The current device tests do not establish arbitrary translation on every browser.
* Choose any of 12 illustrated themes in one step. **More themes** leads to the design options. The extra hundred themes are deferred. The Moonlit Vale, Xubu, Whitehat, Shiba Inu, Ryoshi and the former Neon Cryptopunk keep their previous scenes. The last is now **Cyberpunk**. The two Dreams, the Crow, Enkidu, Gilgamesh and the Old King each have new homepage paintings on both domains.
* Choose one of 12 colored canvases or a preset. Pick a panel color, opacity, font and frame. Use the whole image by default or fill the banner and move the crop in either direction. The saved local cover is re-encoded. Animated GIF banners use the first frame. Files have type, size and structural limits. SVG and executable attachments are not supported. Session data, file metadata and the original unprocessed image do not go in a shared banner.
* Try Gothic, Tablet, Wire, Folio and Mono in both plain appearances. The illustrated mode has 16 frame choices including off. Eight additional fonts are packaged with [their licenses](fonts/).
* Browse a short-code board such as **/caw/**. The 29 entries keep the illustrated directory. A board filter, post detail, parent and reply must agree on the topic. General discussion and unscoped Journal posts stay out of the first board. The Journal still shows the combined feed.
* Open **Explore → Wallet**. Choose an imaginary wallet. Preview registration, deposit, stake, post, like, reCAW, follow, transfer a name, unstake and withdraw. Costs and recipient splits appear before confirmation. Export history before reloading or closing the page. [Read the file without the app](offline/README.md) or use **Recover history** in another browser. Exports include your practice text in plain JSON. No password, private key or extension is involved.

## Earlier release record · Reading 17

Both deployments succeeded on 20 December 2026 UTC. [Website source at 033a9d4811](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/033a9d481109141e79149080a5635ca8852fe98a/sites/common-room) · [Build hashes](evidence/build-17.json) · [Live observations and limits](evidence/public-17.json)

| Public destination | UTC | Published version | Worker bytes | Prior version |
| --- | --- | ---: | ---: | ---: |
| [Developer guide](https://cawmmunity.codes/) | 15:19:37 | 38 | 33,131,802 | 37 |
| [Community Journal](https://cawmmunity.tech/) | 15:21:23 | 35 | 33,073,984 | 34 |

The oversized first attempt did not publish. The final packages compress static content per file. Before delivery all 346 static response bodies matched the earlier local candidate apart from the revision string. HEAD requests, headers, disallowed methods and redirects were checked as well. Installed website sources and settings were compared with the approved pair. Hosting credentials and the production database are absent from the reproduction. The guide shipped first. A paired rollback reverses that order, preserving the Journal database, authentication, migrations and domain configuration. Never replace a live database with test data.

A separate reconstruction used 254 repository files matched to [586b139f27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/586b139f276ab690f94b1c53fec321c320c6fbfc/sites/common-room), with no network connections. Both worker SHA-256 values and the full build report matched. Rebuild output includes local placeholders for the two projects. The source link identifies the code shipped. Later commits provide offline build inputs, evidence, readers and checks.

## What was verified

| Evidence | Result | Boundary |
| --- | --- | --- |
| Signed-out public domains | 172 checks across 10 fresh screen profiles, 34 public file hashes | Firefox, Chromium and WebKit, including phone and tablet emulation |
| Cross-domain navigation and rotations | 8 journeys, 48 sizes, frame inset 3 CSS pixels at every edge | Installed desktop Chrome and Edge with Japanese and Persian |
| Practice wallet | 45 checks in each of 3 browsers on the live page, repeated locally | Only fictional exports, including an independent Python calculation and restoration into a new browser |
| Language selection and phrasebook | 2,088 assertions in 174 combinations | 29 languages, 3 engines, 2 sites. Human translation review remains open |
| Boards and automatic reading | 153 assertions | Real local website and fictional accounts. The model adapter used a test double |
| Layout, art, controls and files | 478 layout, 390 design and 42 attachment checks | Local production bundles with no external uploads |
| Account isolation | 90 single-engine checks plus 26 across separate processes | Invented identities on an in-memory database |
| Server filters and practice accounting | 37 tests | No network or chain needed |
| Old and new versions together | 30 links through upgrade and rollback | Local pairs including already-open tabs |

The WebKit offline emulator also blocked its own local file API, including on a blank page. For the successful public tests we denied HTTP and HTTPS after load, leaving local file reads available. Chromium and Firefox used offline emulation. The close check waits for the native dialog's close event to restore the page address and focus. The first test sampled too early.

**Still open.** A fresh signed-out browser never displayed the previous visitor's account controls in these checks. This does not reproduce two real ChatGPT accounts with one already signed in. Physical iPhone and iPad Safari, Android hardware, independent identity-provider testing and human review of every language remain outstanding. Fresh Windows profiles offered different sets of language packs. A downloadable pair does not prove model installation. No independent protocol custody or community release decision follows from these results.

## Repeat the earlier release locally

For the current pair use the [Reading 17.2 commands](display/README.md#repeat-from-a-clean-checkout).

Follow [the build instructions](inputs/README.md) first. Use the same shell with `w` and `CAW_PAIR` set. The local launcher uses fictional identities and in-memory SQLite. Browser checks use Python Playwright with its three engines installed. The three optional executable overrides are `CAW_FIREFOX_BIN`, `CAW_WEBKIT_BIN` and `CAW_CHROMIUM_BIN`. Do not use a real profile.

```bash
set -euo pipefail
r=sites/common-room
l=sites/clear-light/preview.mjs
for check in identity layout studio locales public_text attachments wallet_flow; do
  python3 -B "$r/tests/$check.py" "$l" "$CAW_PAIR" "$w/$check"
done
for host in cawmmunity.codes cawmmunity.tech; do
  (cd "$w/run/input/$host" && node build-worker.mjs "$host")
done
python3 -B "$r/tests/pair.py" "$l" "$CAW_PAIR" "$w/paired" "$w/run/input"
```

The next tests visit public domains with clean profiles. They deliberately fail on a different release. They never enter a live account or post to the Journal. The last two checks need Playwright for Node and the installed browser channels.

```bash
for site in codes tech; do
  python3 -B "$r/tests/public.py" "$CAW_PAIR/build.json" "$w/public" "$site"
done
python3 -B "$r/tests/wallet_flow.py" --public-simulation "$CAW_PAIR" "$w/public-wallet"
node "$r/tests/native.mjs" "$w/windows" chrome msedge
node "$r/tests/packs.mjs" "$w/windows" chrome msedge
```

## Authority and review

The hosting provider serves the application, maintains sign-in and stores public Journal data. The website operator can change that site. The public sources and local reader make the practice implementation replaceable but cannot authenticate a hosted page or guarantee its availability. All input and display limits here are trial policy. No payment destination, proxy, bridge, administrator key or deployment privilege is added. See [the fourteen questions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/34deddb490b56af130dfde80c7fdd796b68f24c8/release/sepolia/review/comparison) before relying on an economic assumption.

If you repeat a check, report the exact revision, browser or tool version, counts, discrepancies and omissions. Please keep private histories, images, provider sessions and credentials off GitHub.
