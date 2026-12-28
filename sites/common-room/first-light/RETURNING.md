# Reading the Journal and returning to a tab

Two things can look like one login failure. A Journal tab may have stopped showing account controls, or the hosting service may have declined a sign-in. Only the hosting service authenticates people. A support number after using a security key does not identify the cause. Keep that number private and keep the key enabled.

## 日本語でのご案内

ログイン済みでも、ページの再読み込みでこのタブの表示がゲストに戻ることがあります。自分専用の端末でのみ、ログイン後の確認画面で再読み込み時の照合を許可できます。再読み込み後、5分以内に「このタブで再開」を選んで確認してください。ブラウザで同じアカウントの認証が続いている場合に限り再開できます。共有端末ではチェックを外したままにしてください。

認証後のエラー番号は公開せず、必要に応じて [OpenAI サポート](https://help.openai.com/) へ直接お知らせください。セキュリティキーを無効にする必要はありません。

英語表示では、対応する日本語の文を端末上で英訳します。原文に戻せます。対応していない文章には、ブラウザの言語パックが必要になることがあります。利用できない場合はテキストを選択し、端末の翻訳機能があればお使いください。

## What a visitor can do

- Pick English in Language. With automatic translation on, supported Japanese feedback appears in English. Show original restores the text. With automatic translation off, choose Translate on an individual entry. That leaves the saved preference alone.
- The small dictionary recognizes complete expressions about signing in, participation, images, translation and posting. It has no rules keyed by profile or post number. Unknown text stays unchanged unless a local browser translation can handle it. It cannot translate arbitrary Japanese by itself.
- For another sentence, a supporting browser can offer a language pack. The download button now starts the request directly. A progress bar, source-language selector, manual retry and text selection help when the model is not available. Device and browser support differs. See [Chrome’s local translation documentation](https://developer.chrome.com/docs/ai/translator-api).
- The site does not forward posts to a translation service. Links, mentions, code, quoted original cards and markup remain under the control of the original renderer. Text returned from a model is inserted as text. Selecting and using another app is a separate choice.
- On a personal device you can opt in when confirming a hosted sign-in. After a reload the first view is still public. Within five minutes choose **Resume here** and confirm the account check. On a shared device leave the box unchecked and sign out when you finish.

## Trust boundaries

The application cannot renew or override a provider session. The normal top-level hosted sign-in, sign-out and one-use return remain in place. The extra confirmation cannot open a provider login, replay a draft or authorize a write.

On leaving an opted-in tab, the page may place a random salt, a digest of the previous per-view check, a clock value and the local sign-out generation in session storage. It never saves an account name, email, profile ID, session cookie, bearer token, or the previous account context there. The new document removes that hint before drawing the guest view. A discarded tab can leave an expired hint until the next load. This is a convenience on a trusted browser. Always sign out on a shared device.

Only a real reload is eligible. A new navigation, copied link, back/forward restore and sign-out do not opt anyone in. After both button presses the browser makes one read-only presence check. The server derives the answer from the current hosted identity, the old random salt, the site origin and the fresh request tag. A separate randomized view context is issued. Only if the response still matches the same pending request, profile binding, tab, route and deadline does the page attempt a fresh member read. Two different accounts without profiles must fail this comparison even though both have viewer number zero. The old digest is not sent to the site. An old worker without the expected reply, a changed account, an expired session, an interrupted response or an invalid marker must leave a guest view.

The site host remains trusted for identity and availability. A malicious host, compromised browser, or session shared at the provider is outside this check. The opt-in is off by default. No schema, migration, payment, signing or account write path changes in this revision. No claims about service uptime, independent protocol recovery, or public testnet readiness follow from these checks.

## Reproduce on a private build

Build from the pinned inputs used in the [previous Journal checks](./QUOTATIONS.md). Use a matching local release pair. Run these commands from this directory with Node 24, Playwright and its browsers available. Replace PAIR with the absolute build directory. Use a new results directory for each invocation.

```sh
export CAW_BEFORE=/path/to/reading-17.3
export CAW_AFTER="$PAIR"
export CAW_TECH="$PAIR/cawmmunity.tech"
node --test --test-concurrency=1 languages.test.mjs notice.test.mjs journal.test.mjs journal-isolates.test.mjs folios.test.mjs visit.test.mjs
for engine in chromium webkit firefox
do
  node journey.mjs local "$PAIR" "return-$engine" "$engine" visit
done
node visit-results.mjs "$PAIR" return-chromium return-webkit return-firefox
```

For a single screen the optional final width argument selects 390, 820, 1440 or 360. Give the collector the corresponding directories exactly once. The fixture uses invented identities, an in-memory database, and a simulated translator with a denied first request. Only the local composer test makes two posts per screen. Public checks use signed-out GETs. Physical devices, actual account changes, successful native model downloads and the original provider failure require separate evidence.
