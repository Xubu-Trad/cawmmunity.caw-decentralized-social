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

## Sources and licenses

- [Mozilla Translations](https://github.com/mozilla/translations) supplies the [runtime](https://github.com/mozilla-firefox/firefox/tree/4cc89e7b56dfa6d33e9b85deea3fdb9c8c11cffa/toolkit/components/translations/bergamot-translator), [model weights](https://github.com/mozilla/translations/issues/1434), and [WebAssembly engine](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-wasm/records). See [MPL 2.0](local-reader/MPL-2.0.txt). Model pins come from the [v2 records](https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models-v2/records) retrieved on December 28. The site copies no mutable runtime script from an external server.
- [fzstd 0.1.1](https://registry.npmjs.org/fzstd/-/fzstd-0.1.1.tgz) is distributed under [MIT](local-reader/MIT.txt). The assembly step checks the original source and replaces two loose comparisons with strict ones. Coercing the output buffer into a string during a comparison exhausted WebKit memory on the Japanese model. The verifier rejects implicit typed-array string conversions.
