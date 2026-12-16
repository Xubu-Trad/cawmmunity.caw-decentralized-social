# Read, correct or add a language

[English](#where-to-start) · [فارسی](#فارسی) · [Español](#español) · [日本語](#日本語)

**66 priority passages** · [English](../reader-review/wording/en.md) · [日本語](../reader-review/wording/ja.md) · [فارسی](../reader-review/wording/fa.md) · [Español](../reader-review/wording/es.md)

## Where to start

Choose the globe before signing in, search by native name, then choose a language. The same button works on the community site, developer guide, decisions, local rehearsal and offline Ledger. The other names are a request for volunteers. They are not installed translations or a census of the community. A public testnet client has not been published.

To report a problem, give the source ID or visible text, screen, language, proposed wording and reason. Mention a regional usage if it matters. An independent fork, issue or pull request is welcome. Please leave out account details, private screenshots and signatures. Nobody has to disclose where they live, use the hosted Journal or spend tokens to help.

## فارسی

برای بازبینی ترجمه، شناسهٔ عبارت، نام صفحه، متن پیشنهادی و دلیل تغییر را بنویسید. هنگام بررسی مبلغ، کارمزد و انتقال مالکیت، متن انگلیسی و واحد را هم مقایسه کنید. نشانی‌ها و هش‌ها باید از چپ به راست خوانده شوند. لطفاً کلید، عبارت بازیابی یا اطلاعات شخصی نفرستید. این ترجمه پیش‌نویس است.

## Español

Para proponer un cambio, indica la pantalla, el identificador del texto, tu redacción y el motivo. Si una palabra varía según la región, explica dónde se usa. Compara las cantidades y los destinatarios con el original. No compartas claves ni datos personales. Esta traducción es un borrador.

## 日本語

修正案には画面名、文言の ID、提案する表現とその理由を添えてください。金額、支払先、譲渡される権利は原文とも照らし合わせてください。秘密鍵や個人情報は不要です。日本語版は確認中です。

## Reproduce the texts

From the project root on Node 24.20.0, run the following.

~~~sh
node sites/reading/review.mjs /tmp/caw-review-new
node --test sites/reading/catalog.test.mjs
~~~

For release 6, check `home.kicker` and `guide.tag`, all 35 availability and account messages starting at `globe.phase`, and the `home.status` and `review.adjust` warnings in the actual controls. The expanded panel and a keyboard-only path both need review. A dash must never be translated as a balance of zero.

Use an empty destination name. Open `review.html` locally. Find an ID such as `home.status` or `review.adjust` and compare the four columns. The generated JSON files give the effective `{version, lang, messages}` for every ID, including 710 access entries, 70 edition entries, 91 Ledger labels and 89 additional reading strings. `coverage.json` records each language and the SHA-256 of its compact, ordered message map. Review the actual layout as well as the list.

- Legacy evidence is unchanged. The current corrections in [wording.json](wording.json) replace older values at build time, in column order English, Japanese, Spanish, Persian. Edit this overlay for the IDs it contains. Otherwise change [Spanish](locales/es.json) or [Persian](locales/fa.json) directly. Preserve two-space JSON, LF, UTF-8 without a BOM and a final newline.
- A new locale can start from a copy of the generated `en.json`. Set `lang` to a canonical BCP 47 tag. Use all 960 current keys. Add the local name, search aliases and direction to [languages.json](languages.json) if missing. Put the file in `locales/<tag>.json`. Do not extend the four legacy correction columns for a new language. Locales outside those columns supply their own corrected text. A planned locale has no file until every entry has a translation. Test it explicitly in the layout and flow suites including its native search, numbers and direction.
- Preserve all `{placeholders}` including their multiplicity. Do not insert markup, hidden direction characters, currency conversion, thousands separators in identifiers or translation into signed data. The browser places technical values in separate direction-isolated elements. Decimal examples use the local mark, no grouping and at most 18 decimals. Results use integer units.
- Use an independently reproduced build and publish the hashes of the catalog and rendered assets you actually read. A new language or wording change must produce a new candidate and reviewed digests. Keep the previous package for rollback. This checkout has no publisher role or privileged list of readers. Any community can run the build and maintain separate reviewed versions.
- English is the reference for interface text only. The [manifesto and R2 evidence](../../release/sepolia/pilot/RULES.md) remains authoritative where applicable. Translations are interpretations. Preserve source bytes and unresolved questions.

## Glossary for reviewers

| Term | Meaning to preserve | 日本語 | Español | فارسی |
|---|---|---|---|---|
| On hold | Preparation is paused. No public activation. | 保留中 | En pausa | فعلاً متوقف |
| Journal handle | Public hosted name, no on-chain power | ハンドルネーム | Alias del Diario | نام مستعار ژورنال |
| Username NFT | Transferable control of a protocol account | ユーザー名NFT | NFT de nombre de usuario | NFT نام کاربری |
| Available | Spendable credit including earned amounts already settled | 利用可能残高 | Saldo disponible | موجودی قابل استفاده |
| Stake | Amount currently staked | ステーキング中の数量 | Cantidad en staking | مبلغ سهام‌گذاری‌شده |
| Historical earnings | Already recorded amounts. Do not add again. | 収益の累計 | Ganancias acumuladas | سابقهٔ درآمد |
| Sponsored gas | A relay pays network gas. CAW action fees can still apply. | ガス代の肩代わり | Gas patrocinado | هزینهٔ گس با حامی |
| tCAW | Test unit only. Preserve token label. | テスト用 tCAW | tCAW de prueba | tCAW آزمایشی |
| Proof | A local check conditional on a trusted block | 証明 | Prueba | اثبات |

These suggested terms also need fluent review. Compare `review.claim` to exactly 2,000,000,000,000 test units. A Spanish billón is used for one million million here. Review who controls a name, what follows it, what stays in the wallet, what can change before inclusion, and what a final transfer means. The extra transfer experiment has no effect on this display.

## Record a disposition

Record the locale, exact revision and map digest, review date, platform and assistive technology, IDs covered, suggested corrections, open questions and a voluntary public attribution or independent reference. Use separate outcomes for these steps.

1. **Untranslated** means the native label is listed, with no selectable catalog.
2. **Assisted draft** includes machine assistance. A validation pass checks structure and behavior. English has the source role.
3. **Native-reader reviewed** requires the fluent reader's own assessment of the exact language and scope. A six-screen Japanese review on an earlier revision is useful feedback. It does not approve this revision.
4. **Financial and security reviewed** needs an independent bilingual comparison of each critical disclosure, recipient, number, fee, signing scope, recovery warning, privacy claim and error state with the original data and behavior. State any disagreement explicitly.
5. **Approved for publication** requires the applicable release evidence and a separate decision by the publisher for the exact artifact. Release each locale on its own merits. A change to common code reopens affected checks. A missing critical translation blocks a transaction interface. The website exports have no transaction interface.

## Start with one line

Use the [offline workshop](../reader-review/README.md#contribute-a-few-lines-in-another-language) to propose a single passage, save locally and combine partial suggestions for any of the 25 languages still awaiting their first catalog. The file identifies the exact English text and candidate. Collect conflicting suggestions separately and ask a fluent reader to reconcile them. Do not copy a draft file directly into a published catalog. Use the checks and stages above.

## Public conversations

Translate applies to visible public text only. Select the source and target. The original and its author remain intact. Show Original discards the view. The adapter checks for a browser translator already available on the device. No remote service, model download or external fallback is requested by this application. If unavailable the reader can keep reading and posting. The automated available-model case uses a local test double. Translation quality and real model availability are separate. No DM text or private keys belong in this feature.

## Outreach evidence

The [Japanese group](https://openchat.line.me/jp/cover/pg92eIeXgsvq6-ooLmXRKnFbtkQ-IHCZCq54tQQK3KU5AIdOi2ujuatYO0c), [Persian group](https://t.me/cawpersian), [English group](https://t.me/AHuntersDreamCAW), [Korean writing](https://cawmunity.tistory.com/), [old AMA](https://medium.com/@cryptorevolution/caw-ama-recap-crypto-revolution-masters-community-48ed8f1165ee) and [community directory](https://bio.link/caw_hunters) are leads for voluntary review. Directory labels and historical mentions do not establish an active group, its authority or its membership. No additional language outside the 29 has been confirmed from those sources. Suggest a public resource or a missing native name without sending member lists.
