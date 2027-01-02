# Read a post and follow a practice payment

**2 January 2027 UTC · Priority 1 independent recovery remains on hold / not yet independently witnessed.** No collection, booking, delivery, restart or cutoff. This is a local alpha preview on the Reading 17.4.19 code. It makes no release decision. The public protocol, wallet connection, real payment, signing, funded name actions, staking and public Sepolia stay locked. All 14 trial decisions remain open.

## Five-file check

To compare the practice ledger and language choices you do not need a private host, account, build of the server, archive, transaction, model or JavaScript dependencies.

1. Review this revision. Use a clean checkout, Node 24 and a fresh directory containing the five **unmodified public client files** from Reading 17.4.19, source [41c42b34b2](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/41c42b34b2d22151d605eb259f0d4f17969f5d4d). [pins.mjs](pins.mjs) has byte lengths and SHA-256 digests for both the inputs and the expected preview. Either site's paired public folder works.
2. If you already hold the files, use your own copy. If the same reading is still public, the optional first block below fetches just the five static assets without logging in. Public requests can expose network information to the host. No questions, names, posts or results go in these URLs. A new version or transformed response may fail the byte check. Stop on any mismatch. Never substitute new digests to force a pass.
3. Disconnect networking. From the checkout root, run the second block. The command checks bytes in memory before running only the reviewed practice ledger. No files are written. For privately held copies use an empty work area with only the necessary inputs.

~~~sh
# Optional public download, from the checkout root on a connected machine
mkdir reading-inputs &&
for file in room.js i-social.js practice.js wallet.js reading.css
do
  curl -q -fsS --proto '=https' --max-time 30 --max-filesize 300000 \
    "https://cawmmunity.tech/$file" -o "reading-inputs/$file" || break
done
~~~

~~~sh
node --permission --allow-fs-read=. sites/common-room/first-light/preferences/checks.mjs --client reading-inputs
~~~

Require all eight tests and a zero exit status. This checks the transformation of the five client files, simulated balances and language preferences. It omits the two extra page and package checks and does not open a browser. Both sites returned all five pinned files when read signed out on 2 January 2027. A digest alone proves neither host identity nor independent custody. No report is required.

## What to try

**A new post.** Choose a reading language. Automatic translation starts off for a fresh visitor. Previous explicit choices and the prior behavior for saved reading languages are preserved. On the Journal, choose Translate on one public post or open Language and the rules for individual languages. You can use the general setting, automatically translate one source into the selected language or keep that source in the original. The reverse direction has its own preference. This preference is specific to the browser and origin. Other people sharing that browser profile can see the setting. A blocked store keeps the changed rule in memory and shows a warning.

The control covers 29 interface languages. That gives 812 directed pairs of preferences. Available models cover fewer pairs. A local script or phrase hint or an already-installed browser detector can suggest the language. A browser answer below 0.8 confidence, an unsupported language or a plain Chinese tag with no script indication is insufficient on its own. Where individual text blocks give conflicting hints the card keeps the original and offers a manual choice. Hints can still be wrong. Suggestions use the existing draft language catalog with six extra labels per language. Native-speaker review remains open.

The application uses the existing short phrases, on-device APIs and optional pinned language files. A model download takes an explicit action and shows the size where known. The host can observe file requests. Posts are never sent to a new translation provider. If a language pair is unavailable, the manual picker and original remain. A result can be inaccurate. **Show original** restores the rendered text. The source record, author, posts, links, mentions and citations retain their original values. A late reply must not undo a new preference. Only recognized language codes and modes enter the new storage entry. No account, text, detection or reading history goes there.

**A discussion.** On My activity the badges describe why a row is in the feed using existing author, reply and reaction fields. In a board discussion the short links lead to Boards, Latest and, for a signed-in visitor, My activity. Sign-in help separates account selection from support instructions. Login, access checks, query scope and database bindings are unchanged. The test sign-in below is fictional. It does not diagnose a live provider's account chooser.

**A practice payment.** Open the practice wallet and choose **View example** (計算例を見る). No account is necessary. Step through the like, first transfer, reCAW, second transfer and follow. The example has its own action list. Closing returns to the previous practice history. The preview and history for your own simulated actions show what the name carries. The amount from each social charge leaves the acting name. Personal wallet balances stay separate.

**Reading the labels.** In the example, the account above the receipt shows who held the name at that step. The final line of the payment breakdown looks ahead to the last holder in this example. In your own practice history that line still shows the current holder. The arrow reads from the earlier holder to the later one. Japanese uses 第1期, 第2期 and 第3期 to mark each period of ownership. Each change starts a new period.

**Language settings.** The third option, **Keep original** (原文のまま), always leaves the source text visible for the selected pair. Default follows the general translation setting. Neither setting changes the original post.

| Moment for the fictional name | Holder | Available including pending | Staked | Direct to date | Stake earnings to date | Pending within available |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Like | A | 51,900 | 100 | 1,600 | 5,400 | 5,400 |
| Transfer | B | 51,900 | 100 | 1,600 | 5,400 | 5,400 |
| reCAW | B | 45,900 | 100 | 3,600 | 7,400 | 2,000 |
| Transfer | C | 45,900 | 100 | 3,600 | 7,400 | 2,000 |
| Follow | C | 75,900 | 100 | 27,600 | 13,400 | 8,000 |

The totals include the deposits, publications and withdrawal in [the action list](lesson.mjs). At the reCAW, A wrote the original, B held the name when the name received 2,000 and C is the final holder. The other 2,000 goes to the trial pool. Do not add pending amounts or lifetime earnings again. The example maps four local actors into three practice wallets by transferring the other name once. Compare only the five focal states with the [offline reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/05a6e4114f2a8b6fdf185510de2722a2534ecab0/release/sepolia/replay/block-range/logbook/return-lab/ONE-NAME.md) and [local Anvil comparison](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8cb394d71f2d35a1a743cdb8a318a1f398ea972f/integration/local-console/registration/lifecycle/COMPARE-LESSON.md). The histories, actors, action numbers and custody are not identical. None of these checks establishes the correct allocation or registration rule.

## Rebuild the paired preview

For the larger check, use [the retained table pair and its build manifest](../question/README.md#reproduction) and [browser prerequisites](../table/README.md#reproduction). The normal build does not enable this preview. Set `CAW_TABLE_PAIR` to the unchanged Reading 17.4.14 pair. Use fresh output paths. Run from the Git checkout root.

~~~sh
d=sites/common-room/first-light
node "$d/question/build.mjs" "$CAW_TABLE_PAIR" pair-original 41c42b34b2d22151d605eb259f0d4f17969f5d4d 2026-12-31
node "$d/question/build.mjs" "$CAW_TABLE_PAIR" pair-preview "$(git rev-parse HEAD)" 2027-01-02 --preferences
node "$d/preferences/checks.mjs" pair-preview pair-original
CAW_TABLE_PAIR="$CAW_TABLE_PAIR" CAW_QUESTIONS="$PWD/pair-original" \
  node --test --test-concurrency=1 "$d/question/question.test.mjs"
~~~

Both page shells on each site mark the opt-in build **Local alpha preview**. The comparison checks the entire public file list and digests, plus the Journal worker digest. Only the two page shells and five client files per site should change. There is no upload or deployment step.

Use a temporary local browser profile. For the real Japanese model prepare `CAW_LANGUAGE_FILES` as in [the local language file instructions](../STREAMS.md) before disconnecting networking. Only seven cases run without those files. Set `CAW_PLAYWRIGHT` to a local Playwright package and, if needed, `CAW_BROWSER` to the matching executable. Use fresh output paths for each browser.

~~~sh
node "$d/preferences/browser.mjs" pair-preview out-chromium chromium
node "$d/question/browser.mjs" pair-preview out-pages local chromium
~~~

Repeat with `firefox` and `webkit`. The local browser fixture uses loopback and an isolated database with fictional records. The native detection race is simulated. The pack test separately uses an actual model to translate two new Japanese posts. It checks replacement, reference preservation, original text restoration and model reuse. Accuracy needs a fluent reader. The WebKit preference run avoids the inline stylesheet that Playwright adds while taking screenshots. It performs the same action, width and policy checks. This does not test an actual phone, Safari, a live sign-in, separate custody or public protocol readiness.
