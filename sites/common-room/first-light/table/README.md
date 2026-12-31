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
