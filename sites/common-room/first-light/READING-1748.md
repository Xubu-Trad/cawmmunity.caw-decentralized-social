# Reading 17.4.8 · First Light

29 December 2026 UTC · Public website release

The [funded recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains on hold. Nobody needs to collect data, arrange an outage or identify themselves. The two archive holders, independent reference, private verification route and witness remain unconfirmed. This release changed the hosted reader. Practice balances are fictional. No signing, payments, public protocol deployment, contract changes or database replacement took place.

## Try the live reader

- On the public site, open [Roseglass](https://cawmmunity.tech/?theme=roseglass) for the rose window or [Northlight](https://cawmmunity.tech/?theme=northlight) for the aurora. The guide has its own [Roseglass](https://cawmmunity.codes/?theme=roseglass) and [Northlight](https://cawmmunity.codes/?theme=northlight) covers. Theme → More themes lists both. Choose a language on your first visit. Preliminary translations keep their label.
- [The Japanese review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8172459619) confirmed the previous five changes and identified two more. Repeatedly quoting the same post now gives one exact reference line. The editor displays the source already present on the page. A quote of the reply target uses the existing card.
- Cancelling clears an untouched automatic reference inserted in an empty draft. Text or attachments protect a draft in the open tab. Reloading can still lose unsent writing. The unreliable read buttons were removed. No persistent reading tracker was added. [Reply and scope](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8202633480).

## Publication and repeat checks

[Website source at eabe039bf7](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/eabe039bf734c8f6ae1cd57b7406222cfb745354/sites/common-room/first-light) · [Results in JSON](reading-1748.json) · [Build and mirror instructions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/eabe039bf734c8f6ae1cd57b7406222cfb745354/sites/common-room/first-light/ART-AND-QUOTES.md)

| Public site | Version and time UTC | Previous | Static matches | Art matches | Full successful checks UTC |
| --- | --- | --- | ---: | ---: | --- |
| [cawmmunity.codes](https://cawmmunity.codes/) | v52 · 22:49:07 | v51 | 70 | 96 | 22:49:56 and 23:10:44 |
| [cawmmunity.tech](https://cawmmunity.tech/) | v48 · 22:53:53 | v47 | 71 | 96 | 22:54:34 and 23:11:01 |

The guide went first. Both audiences stayed public. Both www hostnames returned HTTP 308 to the corresponding apex over HTTPS. Each static comparison included the current and prior 28 language catalogs. All 96 image digests were distinct and matched on each site.

**Rollout observation.** At 22:49:20 UTC the first guide read returned seven mismatched file digests and 22 missing files. The guide had reached its new version before every asset was available to this client. We held the Journal until the guide passed the complete comparison and browser checks. The later comparisons above had zero mismatches. A single successful version label is insufficient evidence of a complete rollout.

**Page differences.** The returned HTML included one extra inline block with challenge markers. The external script sources and page policy matched the expected build. The browser reported blocked inline execution. Markers cannot establish who inserted a script. The policy remained in place. Both apex pages returned Strict-Transport-Security with max-age 86400. Google Public DNS and Cloudflare each returned a successful authenticated response with signatures for DS, DNSKEY and A on both domains. These are resolver observations. No DNS settings changed.

## How the new artwork fits

The 32 MiB limit on each generated server file is unchanged. Those files are **33,136,252 bytes** on the guide and **33,253,260 bytes** on the Journal, each 150,246 bytes smaller than the prior build. That leaves 418,180 and 301,172 bytes respectively. All 829 existing WebPs per site match their old bytes. Only the reversible text encoding changed.

Each new collection has 48 distinct stills. The 12 original PNG masters were generated for this release. The site uses WebP exports at native crop dimensions, quality 88 for covers and 93 for the remaining scenes. The byte identity claim concerns the previous WebPs and delivery of the new exports. It does not mean a WebP is identical to its PNG master. The eight primary images occupy 1,803,656 bytes before encoding. The remaining 88 images total 6,101,558 bytes and come from [eight pinned data files](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/e521fe9a22750001f359a1c741353b3cbe9668b7/sites/common-room/first-light/gallery). The site checks the size and digest before serving a picture. Missing, redirected or altered data falls back to an embedded cover. This keeps the page usable, though the requested scene can be absent. An upstream service can observe the time and collection requested. Visitor cookies, profile, drafts and arbitrary destination URLs are excluded.

A mirror can reconstruct all 96 images without network access from a verified checkout. Future optional collections can also put the covers in the gallery. The [offline catalog test](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/eabe039bf734c8f6ae1cd57b7406222cfb745354/sites/common-room/first-light/gallery.test.mjs) checks the group index for these two collections below 10,000 bytes in that mode. Names, wording, code and cache capacity still cost space. The live builds keep the eight covers available locally.

The initial language reader fell from 201,836 to 129,770 bytes. The active language fetches its own wording. A catalog count describes interface choices. Automated translation availability depends on the selected pair, browser and language files.

## What the tests covered

- The exact build passed 86 automated tests with no skipped cases and 29 local transport checks. Tests covered original image bytes, all new stills, missing and invalid gallery data, request boundaries and both versions of the language files.
- Signed-out visits used Microsoft Edge 159.0.4402.78, WebKit 26.0, Firefox 146.0.1. Each site covered 390 × 844 and 1440 × 900 in English, 820 × 1180 in Japanese and 360 × 780 in Persian. The tests checked 24 language reloads and 48 new theme views. Phone and tablet checks also covered landscape. WebKit used separate portrait and landscape sessions. The English Edge runs checked the responsive animation, pause and resume. Other gallery runs used reduced motion.
- The four direct theme links passed eight viewport checks. There were no public write requests. Public Journal tests also checked discussion links, reply context and separation of profile posts and replies. The Japanese reply in [thread 13](https://cawmmunity.tech/#journal/post/13) translated into English at 390 and 1440 pixels using the site's four language files. Both checks restored the original and reloaded translation. The report stores no post text. A few meaning checks cannot certify translation quality.
- Sign-in and editor checks used fictional accounts on isolated local copies. The tests exercised three quote and cancel cycles, parent cards, edited drafts and attachments. Separate local visitors checked topic isolation and sign-out. At 390 pixels, Following labels on profiles and posts measured at least 6.7 to one across 19 illustrated and ten plain choices.
- These checks do not establish an actual provider login, physical iPhone, iPad or Safari behavior. They provide no proof of protocol custody, a fresh checkpoint or readiness to accept real funds.

## Repeat or roll back

Start with the [pinned build instructions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/eabe039bf734c8f6ae1cd57b7406222cfb745354/sites/common-room/first-light/ART-AND-QUOTES.md). Use Node 24 and the documented browser driver. Keep each output path new. The extra browser checks here use the test files beside this record against a pair built from the source revision above. The two added checks change no shipped code.

~~~sh
node public-files.mjs codes PAIR guide-check.json
node public-files.mjs tech PAIR journal-check.json
node public-appearance.mjs PAIR direct-links.json
node journey.mjs tech PAIR guest-results chromium examples
node journey.mjs tech PAIR translation-390 chromium read-reply 390 13 14
node journey.mjs local PAIR style-results chromium selected-styles 390
~~~

The public thread may change or be withdrawn. A failed example should be reported without copying the post or any account information. To roll back, restore the previous website versions in their existing projects while retaining the Journal service, data, bindings and audiences. Recheck both public domains, guest access and file digests before announcing the result.
