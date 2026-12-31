# The Lantern Table

An optional two-person Texas Hold’em game in the hosted website alpha. Open **Journal → ♠ Hold’em** or the **Explore seal → ♠ Hold’em**. Try a hand against the house crow without signing in. With a Journal profile, choose **Find a seat** for a match or **Create a table** to share a one-use seat code privately with one other member. Closing the panel leaves the seat available to its player until departure or expiry. Choosing **Leave table** ends the table for both players.

The table borrows the active scene and accent. Plain reading modes keep the felt and cards without background art. Use the chat button on phones. On large screens chat starts alongside the table. The existing language picker sets all table controls and quick greetings, including a greeting received in a different language. Free text stays as written. Non-English labels are drafts.

## Limits and privacy

* Everyone starts with 1,000 fictional chips. Small and big blinds are 10 and 20. Bets stop at what the other player can match. Ties split the pot. Only both seats together can request a fresh hand after a result. No buy-in, prize, payout, chip purchase, persistent score, CAW, wallet, signature, stake or transfer. No gameplay enters any protocol record.
* The host deals, enforces turns and can see the cards. A player receives their own cards and the board as it appears. Opposing cards appear only at showdown. There is no spectator route, public room list or profile name in the game response. The site still authenticates members and stores internal seat associations. Someone who obtains an unused invitation can take its second seat. Do not post codes publicly.
* Table chat is **hosted and not end-to-end encrypted**. Never put private information in chat. Only the two seats have access through the app. The client renders text, never markup. Messages and four quick greetings share a 2.5-second per-seat rate limit. There is room for eight recent messages, each at most 140 characters, shown for up to three minutes. Mute hides chat on this device. The other player could save what they see. Practice messages stay in tab memory.
* Chat cannot extend a session or count as a move. A table expires after 15 minutes without play or 90 minutes total. Seats cannot read an expired table. The next active read or send trims old messages. Leaving or erasing a profile removes its room. Expired rows are cleaned up opportunistically, including on the next match request. A row can remain stored until cleanup, and the host can retain backups. No promise of anonymity from the host or guaranteed physical deletion at a particular instant.
* This optional service requires the Journal backend. The existing sign-in, same-origin, request and profile checks surround every member request. No wallet, new user roles, service keys or administrator controls are added. Table messages never become Journal posts. Nothing here enrolls anyone in a recovery exercise or establishes a checkpoint.

## Reproduction

Use the published Reading 17.4.13 pair (revision `1cf95d0da1fd974e4563a97fe548ad5b7130b626`) with its original `build.json`, matching server and public files. Use Node 24 with SQLite support. From this directory, with absolute sibling paths to the original pair and a fresh output directory, run

```sh
export CAW_FIRST_LIGHT="$OLD_PAIR/cawmmunity.tech"
node build.mjs "$OLD_PAIR" "$NEW_PAIR" "$REVISION" 2026-12-31
export CAW_TABLE_PAIR="$NEW_PAIR"
node --test --test-concurrency=1 *.test.mjs
```

Use the reviewed source revision for `REVISION`. The builder checks the previous label, baseline hashes, exact changed files, extracted asset bytes, type and worker size. Restore the previous source and server together for a rollback. Leave any additive table in place pending a separate data review.

For isolated browser checks set `CAW_PLAYWRIGHT` to an installed Playwright package and optionally `CAW_BROWSER` to an installed Chromium executable. Use the same local language fixtures as the previous Journal suite via `CAW_LANGUAGE_FILES`.

```sh
for mode in local members looks langs small
do
  node browser.mjs "$NEW_PAIR" "$OUT/$mode" "$mode"
done
```

The member test uses two independent fictional profiles and an in-memory Journal on loopback. It checks invitation, reconnection, two-way chat, localized greetings, showdown, a new hand, exit, a fresh quick match and an unread message. The separate `public` mode checks signed-out pages and practice. It blocks logins and writes. A local paired test is not a public two-member test or evidence of a physical device check.

## Extended checks of Reading 17.4.14

To check the hand ranking independently of the deal, run `node check-deck.mjs`. The published production evaluator is unchanged. The check enumerates every unordered set of five distinct cards. For each category it compares the number of distinct scores, the number of suit assignments for every score and the order of categories against combinatorial counts.

The local run on Node 24.22.3 accounted for 2,598,960 hands and 7,462 different hand strengths. It covered 1,302,540 high cards, 1,098,240 pairs, 123,552 two pairs, 54,912 three of a kind, 10,200 straights, 5,108 flushes, 3,744 full houses, 624 four of a kind and 40 straight flushes including the four royals. This count alone cannot demonstrate the fairness of a hosted deal.

To put both fictional members at **the same table in different browser engines**, add a second engine after the first. The last argument is accepted only in the local `members` case. With the other browser prerequisites above and both engines installed, run

```sh
node browser.mjs "$NEW_PAIR" "$OUT/mixed" members firefox webkit
node browser.mjs "$NEW_PAIR" "$OUT/reverse" members webkit firefox
```

Use `CAW_BROWSER` for the first executable and `CAW_SECOND_BROWSER` for the second if using custom local paths. Keep both sessions, SQLite and the server in the same loopback-only disposable environment. The first seat uses English at 1380 × 940 in Moonlit Vale. The second uses Japanese at 390 × 844 in The Old King. The test checks two-way chat, a localized quick greeting, mute, hidden hands, rejoining, all eight turns, matching boards and revealed cards, a second hand, leaving, a separate quick match and its unread message.

The first mixed run reached showdown but the test expected the internal UI label `turn`. The renderer uses `fourth` to distinguish that card from a player's turn. The test now maps that UI label to the poker street, and still checks the exact eight actions. The application and the release did not change.

Both directions passed locally on 31 December using Firefox 146.0.1 and Linux WebKit 26.0 against the build at [ed91c06fcc](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/ed91c06fcc8ea7e60478434912baf625d6ccee86/sites/common-room/first-light/table). See [aggregate results](checks.json). These sessions used no production accounts. A phone viewport in WebKit does not establish how a physical iPhone behaves.

### Leaving a shared screen

Use the same isolated server and two fictional members. The optional last argument picks the player who signs out. Reversing the browsers also puts each engine at each screen size.

```sh
for seat in exit-phone exit-desktop
do
  node browser.mjs "$NEW_PAIR" "$OUT/firefox-$seat" members firefox webkit "$seat"
  node browser.mjs "$NEW_PAIR" "$OUT/webkit-$seat" members webkit firefox "$seat"
done
```

One player sends a message, enters an unsent draft, closes the panel and signs out of the Journal. Navigate back, then reload. Both visits must show a guest with a sign-in prompt for member play. Check that cards, chat, seat code and the draft do not appear. Neither message should occur in the page text, local storage or session storage on that guest screen. The signed-out browser must make no further POST requests during these visits. The other player can reopen the game and see the sent message. The draft stays off their screen. Leaving the table should return them to the welcome screen with no chat or seat code.

All four local cases passed on 31 December 2026. An earlier check expected the invitation screen after leaving voluntarily. The player who leaves returns to the welcome screen. The check now asserts that destination. No shipped code changed. This exercise uses the local sign-in fixture. It cannot verify a hosting provider’s sign-out, retention, a real second account or the browser history on every device. Signing out of the Journal and ending a table are different actions. Choose **Leave table** to end the room for both players.
