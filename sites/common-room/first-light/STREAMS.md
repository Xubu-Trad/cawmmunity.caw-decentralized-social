# Journal activity and translation on this device

Reading 17.4.7 is a website change. The guide explains the feature. The public Journal runs on cawmmunity.tech. See [the return and sign-in checks](RETURNING.md) for the earlier release and [the recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) for the separate protocol work. Real payments, wallet connections and signing remain off.

## Read a discussion

- **Latest activity** combines public Journal posts, board threads and replies, newest posts first. Use the board label to see just that discussion. The parent card opens the original post.
- **My activity** appears after confirming your own account. It includes your posts and replies, direct replies to your posts, and posts you liked or reCAWed. A post appears once even when more than one reason applies.
- **My profile** opens on your own top-level posts. A member's public profile also opens on their own posts. Use Replies or reCAW to switch sections. A repost credits the original author.
- A highlighted **Following** button uses dark ink. **Sign out** stays near the top as you scroll through the Journal. It is also in Explore and beside your name in the profile editor. Guest views and suspended member views do not offer the extra account link.

Marks and follows store current relationships without event timestamps. Counts and selections reflect those relationships. The feed orders the original posts by post ID and does not invent a timeline of individual likes or follows. Deleted material stays unavailable. No new table, user ID parameter, privileged account or authentication mechanism is required.

## Read a new post in another language

Choose your reading language. If a supported browser already has a suitable translator, the Journal can use it. Otherwise look under the public post for **Download & translate**. Japanese to English needs up to 41 MB the first time. A download starts only with a reader action. After the files are saved, automatic translation can read new posts in the same detected language on that browser. Leave the post open during the first download. Use **Show original** to compare.

Use **Translate into** to correct a guessed language or choose a different destination for just one post. For an unrecognized language, open **Translate** and choose both languages. If automatic translation is off, press Translate first. A language pack downloaded on one device is local to that browser. Removing site data or using a temporary browser can require another download. Low memory, private storage limits, network failures and unsupported pairs can leave the original visible. The text selection action remains available.

### 日本語

表示言語を選択してください。投稿の下で「ダウンロードして翻訳」を押すと、言語ファイルを取得します。自動翻訳がオンの場合、ファイルを保存したブラウザでは、同じ言語と判定された新しい投稿や返信も翻訳できます。言語の判定が違う場合は、投稿ごとに元の言語と翻訳先を選び直せます。原文に戻して内容を確認してください。投稿の文章を外部の翻訳サービスには送りません。ブラウザの制限などで保存できない場合、再度ダウンロードが必要です。

認証画面でエラーが出る問題は別件です。セキュリティキーを無効にせず、エラー番号や個人情報は公開しないでください。

## Boundaries

- This catalog has English and 57 other languages with models both ways. It also has Norwegian Nynorsk as input. For two non-English languages, the local engine uses English as an intermediate step. 28 of 29 interface languages have a model path, including Filipino via Tagalog. Swahili lacks a pinned pair in this snapshot. Machine translations can be wrong. Short, mixed-language and unusual posts may need manual language selection.
- Only rendered public post prose reaches the dedicated worker. The worker does not receive an account or a draft. Formatting, mentions, hashtags and link destinations are kept separately. Machine output is applied as text. The original publication stays intact. Private messaging remains unavailable.
- The browser requests fixed, public files from the same origin, without credentials, referrer or post data. A separate read-only route takes an exact catalog digest and constructs a new GET for the corresponding public Mozilla file. The route rejects queries, arbitrary destinations, credentials, cross-site requests, redirects and incomplete or oversized bodies. The app forwards no visitor headers. The hosting and download infrastructure can still observe network metadata and file choices.
- The main page keeps its content policy. Only the dedicated worker may compile WebAssembly. It verifies the engine and compressed files by length and SHA-256 before use, checks the expanded bytes again, and rechecks local files. The file store contains verified language assets. Local preferences include enabled pairs. Original text and translations are not persisted by this translation feature.
- The downloadable files are a replaceable reading aid. A failed download cannot block public reading, account recovery or publishing. Evidence for a hosted UI has no effect on the independent custody or checkpoint gates.

## Public checks · 2026-12-29 UTC

| Site | Version | Published UTC | Hosted source | Rollback |
|---|---:|---|---|---|
| [Guide](https://cawmmunity.codes/#changes) | 51 | 00:22:00 | `3a635c52619ae120205d4b27fe45b60727b66c70` | 50 |
| [Journal](https://cawmmunity.tech/#journal) | 47 | 00:27:31 | `5edbefc02dcf0280adf74c877f47d3461d73515f` | 46 |

Both sites were built from [`612e29015a1c36289668076dc29b7db8f3e075a7`](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/612e29015a1c36289668076dc29b7db8f3e075a7/sites/common-room/first-light). The [machine-readable evidence](results/journal-streams.json) lists the hosted versions, preceding sources, verification times and file digests. The deployment changes no access setting, database binding or table. The build compared 829 protected artwork files on each site. The public delivery check sampled the HTML, 40 guide assets and 41 Journal assets, including all 28 additional interface language files on each. The templates and the delivered HTML have the same external script list and page policy. The evidence records extra inline code bearing challenge markers and any browser refusals separately. Markers alone cannot establish who added it.

**What we checked on the public domains.** Fresh guest sessions used Edge, WebKit GTK and Firefox. We checked the English, Japanese and Persian interfaces. Tests covered portrait and landscape layouts on simulated screens from 360 to 1440 CSS pixels wide. In the [reported thread](https://cawmmunity.tech/#journal/post/13), each engine translated the Japanese reply into English, switched back to the original and read it again after a reload. We checked the download requests for unexpected destinations, account headers and post data. The public tests performed only reads. We did not enter an account or post test content on either live website.

**What changed on the way to verification.** The first reads immediately after publication matched 39 of 40 checks on the guide and 37 of 41 on the Journal. One guide file and three Journal files differed. The first check of the Journal language worker returned HTTP 404. A direct read of each file and two later full comparisons matched the release on both domains. The cause of the initial differences was not established. The first strict translation test counted two blocked inline-script reports and stopped. The revised test records the reports, checks the challenge markers at delivery and rejects other inline scripts or a different reported source. We did not relax the policy or authorize an inline script.

**Public discussions.** [Review and response](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8169557426). The initial navigation test expected replies #15 and #16. Both individual public pages reported removal. The check now records that outcome without reading removed content. On the six remaining visible replies, it checked parent links, board context and the absence of an automatic title. We checked profile separation by opening the author from reply #14 and moving between Posts and Replies. The local multiline test also exercised the reply editor and a saved draft.

**What we checked locally.** The browser tests used fictional accounts to exercise the signed-in views and an unrelated guest. They checked profile tabs, board isolation, new replies, the sign-out controls and automatic translation after the initial download. The lowest measured selected Following contrast in those checks was 16.55 to 1. Across twelve long-discussion runs with 56 replies each, the maximum return drift was 0 CSS pixels. The test caught an earlier bug that treated the first link as the parent. The expanded reader now uses the reply's parent ID, even when a preview replaces its original link. All 69 release tests passed locally.

**Still open.** Simulated screens and WebKit GTK cannot establish behavior on a physical iPhone or iPad. Successful authentication, the reported host-side error, security keys and actual provider session invalidation were outside this read-only public check. Translation tests confirm delivery and switching for the listed examples. They cannot establish translation quality for every message or language. Interface translations remain preliminary. The timeline includes written content. It does not assign invented dates to follows, likes or reCAWs.

## Reproduce

Start from the same paired 17.3 input used by this directory's builder. Use Node 24 and an empty output folder. Set REVISION to the website source commit and DAY to its release day in UTC. The builder checks the 17.3 baseline and the engine sources. Run the commands below from this directory. Use disposable paths outside either website tree.

```sh
node build.mjs "$BASE" "$PAIR" "$REVISION" "$DAY"
export CAW_TECH="$PAIR/cawmmunity.tech" CAW_BEFORE="$BASE"
node --test --test-concurrency=1 streams.test.mjs folios.test.mjs journal.test.mjs journal-isolates.test.mjs languages.test.mjs notice.test.mjs visit.test.mjs
export CAW_LANGUAGE_FILES="$LAB/files"
node local-reader/fetch-packs.mjs "$CAW_LANGUAGE_FILES"
node local-reader/verify.mjs "$CAW_LANGUAGE_FILES" ja en
node local-reader/verify.mjs "$CAW_LANGUAGE_FILES" en ja
node local-reader/verify.mjs "$CAW_LANGUAGE_FILES" ja es
node journey.mjs local "$PAIR" "$LAB/phone" chromium streams 390
node journey.mjs local "$PAIR" "$LAB/tablet" webkit streams 820
node journey.mjs local "$PAIR" "$LAB/desktop" firefox streams 1440
```

Create the lab directory first. Fetching the pinned test files is the network step. Keep the files outside Git. The verifier refuses a corrupted binary, checks output on sample text and rejects an oversized request. Browser tests use Playwright with the selected browser installed. CAW_PLAYWRIGHT may point to a local installation. CAW_BROWSER may select the browser executable. Each run needs a new output directory.

The streams checks use a temporary local database, two invented accounts and a separate guest window. Set CAW_PACK_CDN=1 only to explicitly opt into retrieving the language files during the test. Both paths use the built file handler. The local test disables native translation to exercise the portable path. The separate signed-out read test accepts a visible Japanese reply and its parent by public number. It sends GETs only and records status and counts without copying a public message into the report.

```sh
node journey.mjs tech "$PAIR" "$LAB/public" chromium read-reply 390 "$PARENT" "$REPLY"
```

In this evidence revision the Journal test harness also checks live example links from the shared review. Run from this directory with the pair built from the release source. Use only public GETs. Do not log in. A removed example is recorded separately and is never restored by the tests. A newer public page can change the count or move an example past the first page. The profile and editor tests with invented accounts remain the repeatable check.

```sh
node local-reader/review-pairs.mjs "$PAIR"
node journey.mjs tech "$PAIR" "$LAB/guest" webkit examples
node journey.mjs tech "$PAIR" "$LAB/guest-language" webkit read-reply 820 13 14
node journey.mjs local "$PAIR" "$LAB/profile" firefox folios
node journey.mjs local "$PAIR" "$LAB/session" chromium visit
```

The reply test now also checks English words for the sign-in, account and error concepts in the reported example. Earlier checks recorded language switching, the file transfers and the return after refresh. The offline check verifies the available routes and declared sizes. Translation quality still needs review. Use a new output directory on each run.

**Language files checked 29 December UTC.** The [model catalog](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models-v2/records) listed 115 directions. We checked all 350 file references, covering 335 distinct compressed files, against the published names, lengths and digests. We compared the recorded values for both compressed and unpacked content. The [engine list](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-wasm/records) matched the WebAssembly file. Five in-memory changes to a name, length or digest failed the check. This compares metadata. The browser and offline reader exercises separately test translation with the downloaded files. A later change to the lists requires review before using different files.

Run the optional [catalog comparison](local-reader/review-catalog.mjs) with `node local-reader/review-catalog.mjs --public-list`. It contacts only those two public lists and does not update the Journal.

## Following on the profile and on a post

The label could take the muted author color while its selected button stayed bright. The site sets the text and fill colors on both the button and its inner label. The [additional checks](results/selected-styles.json) cover 17 illustrated presets and all five plain styles in both light and dark. The smallest measured ratios were 16.55 to 1 on illustrated pages, 6.7 to 1 on plain light and 16.89 to 1 on plain dark.

The test selects each preset with the controls on a fictional profile. It reads the label and button colors after short transitions, converts them to sRGB using the browser and compares their relative luminance. A ratio below 4.5 to 1, clipped label, translucent ink or button under 44 CSS pixels tall fails the test. The first local run needed the adjacent fixture module. An earlier color reader could not parse an intermediate OKLab value. The current check handles that conversion in the browser.

Edge, Chrome, Firefox and WebKit GTK each covered 360, 390, 820 and 1440 CSS pixels. English, Japanese and Persian views are included. The 864 readings count two controls per style and size in each browser. They do not test every possible custom palette, forced colors or real iOS Safari.

Run these commands with the same built pair and Playwright setup. The test uses invented posts and a local database. It needs no translation model download. Use an empty output path for each run.

```sh
node journey.mjs local "$PAIR" "$LAB/follow-webkit" webkit selected-styles
node journey.mjs local "$PAIR" "$LAB/follow-firefox" firefox selected-styles
node journey.mjs local "$PAIR" "$LAB/follow-chromium" chromium selected-styles
```

For Chrome and Edge set CAW_BROWSER to the corresponding executable and use chromium with separate output directories. The optional width at the end selects a single view.

**Another public check.** A fresh Chrome profile read both websites, checked the board and parent links, switched between profile sections and translated the reported Japanese reply. Reload preserved the English reading. The separate posting and sign-out checks still use local test identities. This is an addition to the release evidence. The published websites and the [earlier results](results/journal-streams.json) stayed unchanged.

## If the translation download stops

Retry the download under the original post. The button shows the size of a full pack. Files already saved and verified can be reused. If the browser cannot save them, translation can work in memory and another download may be needed next time. Clearing all website data can remove working files.

The [additional checks](results/selected-styles.json) cover three paths through the real translation engine. Each run interrupted a file, opened a fresh reader, retried, reloaded and then checked a damaged stored file and a full cache. The worker requested nothing when downloads were disabled. It rejected the damaged copy, requested just that file on the next permitted attempt and did not mark the pack saved when writes failed.

| Source and destination | Files required | Complete files kept | Files fetched on retry |
|---|---:|---:|---:|
| Japanese to English | 4 | 2 | 2 |
| English to Japanese | 5 | 2 | 3 |
| Japanese to Spanish through English | 7 | 3 | 4 |

In a separate local browser exercise we sent a one-byte third file. The original Japanese stayed readable. After the reader pressed the button again, the remaining two files arrived. A new post translated on refresh. Switching the reply to Spanish and signing out also worked. The first Chrome attempt read profile labels during the move to the board. We now wait for the profile and original card to leave before checking the replacement cards. This change affects the test alone.

Use local files prepared above. The worker check uses a simulated file cache and the browser check uses a disposable browser context. Neither simulates exhaustion of a real phone's storage. Use a new output folder per browser and leave CAW_PACK_CDN unset.

```sh
node --expose-gc local-reader/verify.mjs "$CAW_LANGUAGE_FILES" ja en --interrupt
node --expose-gc local-reader/verify.mjs "$CAW_LANGUAGE_FILES" en ja --interrupt
node --expose-gc local-reader/verify.mjs "$CAW_LANGUAGE_FILES" ja es --interrupt
CAW_TEST_SHORT_LANGUAGE_FILE=1 node journey.mjs local "$PAIR" "$LAB/retry-webkit" webkit streams 390
CAW_TEST_SHORT_LANGUAGE_FILE=1 node journey.mjs local "$PAIR" "$LAB/retry-firefox" firefox streams 820
CAW_TEST_SHORT_LANGUAGE_FILE=1 node journey.mjs local "$PAIR" "$LAB/retry-chromium" chromium streams 390
```

## Sources and licenses

- [Mozilla Translations](https://github.com/mozilla/translations) supplies the [runtime](https://github.com/mozilla-firefox/firefox/tree/4cc89e7b56dfa6d33e9b85deea3fdb9c8c11cffa/toolkit/components/translations/bergamot-translator), [model weights](https://github.com/mozilla/translations/issues/1434), and [WebAssembly engine](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-wasm/records). See [MPL 2.0](local-reader/MPL-2.0.txt). Model pins come from the [v2 records](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models-v2/records) retrieved on December 28. The site copies no mutable runtime script from an external server.
- [fzstd 0.1.1](https://registry.npmjs.org/fzstd/-/fzstd-0.1.1.tgz) is distributed under [MIT](local-reader/MIT.txt). The assembly step checks the original source and replaces two loose comparisons with strict ones. Coercing the output buffer into a string during a comparison exhausted WebKit memory on the Japanese model. The verifier rejects implicit typed-array string conversions.
