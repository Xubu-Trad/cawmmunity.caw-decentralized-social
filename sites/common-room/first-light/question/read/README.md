# One question to share

[English](en.md) · [日本語の下訳](ja.md)

In the public Journal a like is free. In this fictional example a like would cost 2,000 test CAW under either interpretation. Should it all go to the writer, should stakers share it, or would you propose another rule? All 14 questions remain open.

## Read in any of the 29 languages

Download [like.html](like.html) using the download button on GitHub, then open that one file in a browser. It opens in English. Select the language in the upper corner to switch. Append a language code such as `#ja`, `#fa` or `#es` to open the file in that language. Translations are drafts. For a link to a single question that opens without downloading anything, use the English or Japanese page above.

The [feedback in #107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8246366016) identified two obstacles to sharing. The language choice covered the question and the site linked to a game. These three handouts keep the question separate. The game links remain on the hosted websites. This file does not change them or record participation.

The HTML has no script, account, server, cookie, storage, form, external image, font or analytics. There is nowhere to send a reply from the file. Only the three source links lead out of the file. Following one requests the original text from GitHub. Reading a file offline cannot make opening links or visiting GitHub anonymous.

## How to read the comparison

The source describes tipping the original poster in lines 54–55 and 118 without a percentage in either passage. A is an interpretation. Line 139 supplies the explicit 80/20 split used for B. The writer still holds the name in this example and there are eligible stakers. The 400 would be shared by the group. The recipient after a transfer and the empty pool case are separate open questions.

## Reproduce the offline checks

From this directory, use Node.js 24 and a fresh output name. The renderer uses the [same wording](../words.json) and [same number check](../insert.mjs) as the local 17.4.18 website candidate. No site setup or hosted access is needed.

```sh
node --test read.test.mjs
node render.mjs example.html
node check.mjs example.html browser-results chromium
```

Only the browser check needs Playwright. Use its installed browser, or set CAW_PLAYWRIGHT to an installed package and CAW_BROWSER to the corresponding browser executable. Use a fresh results directory. The check opens only the local file in an offline browser context. It checks the language switch, keyboard navigation, history, translated question, amounts, source notes, focus targets, bounds and destinations. Native-language review and physical device checks are still open.

On 31 December 2026 UTC, six file tests passed. Edge 159.0.4402.78 on Windows passed 116 language and size combinations. The question and table fit without scrolling in all 116. Opening the source notes can require scrolling. There were zero unexpected requests or reported browser errors. These are additional checks of a separate handout, outside the 136 website checks.

| Width | Height | Languages | Lowest table edge in CSS pixels |
| ---: | ---: | ---: | ---: |
| 320 | 700 | 29 | 681 |
| 390 | 844 | 29 | 595 |
| 820 | 1180 | 29 | 624 |
| 1366 | 880 | 29 | 645 |

Generated file size is 98024 bytes. SHA-256 over the generated UTF-8 file with LF line endings is `28925623f3bee27fb5c218d5da385ef687a7c2109f5e24945a16f64bbb418449`.

## Will it fit a future website build?

**Local packaging check only.** The public websites have no dedicated share route from this work. Use the links at the top of this page. This does not change the current release or the prepared 17.4.18 pair.

From a [reproduced website pair](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/184f5ac48a041ba8b53359d74ebba5b74f4b6c2c/sites/common-room/first-light/question/README.md#reproduction) at `184f5ac48a041ba8b53359d74ebba5b74f4b6c2c`, run [fit.mjs](fit.mjs) here with Node 24.4 or newer. Supply the directory containing the two built sites and their `build.json`, then a fresh report path in a separate directory. The temporary build requires about 135 MiB of free space. Keep your originals outside that results directory.

~~~sh
node fit.mjs "$CAW_QUESTIONS" "$OUT/share-report.json"
~~~

Each unmodified builder first reproduced its reference package byte for byte. The check then added only `public/like.html` to a temporary copy. The local server returned the identical handout for `/like` and `/like.html` with the expected style hash and restrictions on scripts, forms and framing. Both paths answered HEAD, rejected POST and used no database binding. The home document and all 837 WebP assets per site remained intact. The test uses a dummy hosting manifest, no deployment credential, no real visitor records and no outside requests. It discards the temporary copies.

| Local build | Original bytes | With handout | Space left below 32 MiB |
| --- | ---: | ---: | ---: |
| cawmmunity.codes | 33,277,133 | 33,303,521 | 250,911 |
| cawmmunity.tech | 33,411,601 | 33,437,989 | 116,443 |

[File digests and measurements](fit-checked.json) · Each package grew by 26,388 bytes. A future publication still needs to verify the selected source revision, both public URLs, browser behavior and rollback versions.
