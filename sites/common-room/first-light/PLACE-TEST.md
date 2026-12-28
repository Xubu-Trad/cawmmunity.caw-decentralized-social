# Keep your place in the Journal

On Reading 17.4.1, a Like on reply 30 succeeded. The reader closed, the second page of replies disappeared, and closing the post could no longer return focus to its opener. Loading older entries also collapsed text that the reader had expanded on page one. Both failures were reproduced in a local browser with fictional people.

## First visit

The content behind a language choice may arrive between pressing and releasing the confirmation button. The local test holds the actual language file until contact, checks the button position, drags away without confirming, then completes a different choice. A Firefox touch-capable browser context sent a mouse press with no pointer event. That reproduced early preview in the Guide and a moving button in the Journal. The same test covers both sites, with the regular keyboard and pointer paths left in place. The fallback waits only for a primary press. It never generates a click, captures input or saves a cancelled preview.

## What changes

- A Like, reCAW or follow gets one write. A separate read checks the resulting counts and state. It uses the existing post or profile lookup with `before=1`. All note IDs are positive, so the server returns the selected row or profile without an unrelated page of entries.
- A confirmed result updates the existing controls, including other visible follow buttons for the same writer. The reader, draft, loaded replies, current selection and media stay in place. No client-side counter increment is treated as confirmation.
- On an uncertain result the affected controls pause. **Refresh** in that notice reads the result again. It never repeats a write. A different viewer ends the active view. Reopening a tab, disconnecting or signing out can still end a session and discard its in-memory drafts.
- Loading older posts checks the whole page before appending. IDs have to decrease strictly and stay below the cursor. The board, parent and current viewer checks still apply. A rejected response leaves the existing rows in place. When navigating by keyboard, focus moves from the load button to the first new entry.
- Removing a share from your profile or unfollowing in Following can change which rows belong in that view. Those actions refresh the filter. The same applies to a removed post. Other people's edits are visible on a fresh read. The reader does not subscribe to their live changes.
- The two status messages and release note are available in 29 choices. Translations are preliminary. Already open pages still use their original 28 integrity-checked language files. Neither the database nor the sign-in checks change.

## A first visit in progress

On 28 December WebKit received Japanese with HTTP 200 but the first-language dialog on the guide remained open. That run did not log pointer positions. A separate local test delivered a translation during a press. On 17.4.2, the loading line disappeared and the confirmation moved by up to 31 CSS pixels. The press missed on Persian at 360 and Spanish at 1440 in Edge. That reproduces one way to miss a press. The original timeout remains unattributed.

[The first-visit checks](first-press.mjs) delay the unmodified response on loopback until contact. They require a stable button, a native drag that leaves the preview unsaved, then a single release on the button that saves the next selection. The other tests still reject missing or altered words. No account is needed.

## Repeat offline

Use LF endings, Node 24, the [published input requirements](../inputs/README.md) and Playwright with the three installed engines. For an external Playwright package set `CAW_PLAYWRIGHT` to its absolute directory. Choose the source commit recorded in the release, then run from the checkout root. Use fresh output directories. A later documentation commit will stamp a different revision into a new build.

```sh
set -eu
umask 077
w=$(mktemp -d)
r=sites/common-room
f="$r/first-light"
revision=$(git rev-parse HEAD)
node "$r/transport/reproduce.mjs" "$w/before"
node "$r/lanterns/build.mjs" "$w/before/pair" "$w/night" 54cef3a836741f0147a3e4913348fc06e13038d3
export CAW_BEFORE="$w/night"
node "$f/build.mjs" "$CAW_BEFORE" "$w/pair" "$revision" 2026-12-28
export CAW_TECH="$w/pair/cawmmunity.tech"
node --test --test-concurrency=1 "$f/languages.test.mjs" "$f/notice.test.mjs" \
  "$f/journal.test.mjs" "$f/journal-isolates.test.mjs"
for engine in chromium webkit firefox; do
  node "$f/journey.mjs" local "$w/pair" "$w/$engine" "$engine"
  node "$f/journey.mjs" local "$w/pair" "$w/long-$engine" "$engine" long
done
node "$f/results.mjs" "$w/pair" "$w/chromium" "$w/firefox" "$w/webkit"
node "$f/long-results.mjs" "$w/pair" "$w/long-chromium" "$w/long-firefox" "$w/long-webkit"
```

For smaller computers add one width after `long` per run and pass all resulting directories to the last command. Use 390, 820, 1440 and 360. The checker requires one of each per engine with the same revision, Worker and engine version. It rejects a repeated screen, a missing case and a drift above one CSS pixel. Keep the original logs and report disagreements. A summary cannot authenticate who ran a browser.

## What to look for

The local server creates a fresh in-memory database for each size. The longer fixture has 123 entries. A browser route repeats the final row of a guest page, drops one confirmation, changes the board on another, then presents the wrong viewer on the last check. It never fabricates a successful write. The assertions cover 56 replies, 50 board posts, two read-only retries, guest sign-in by choice, profiles, Following, a retained draft, and focus after Escape. Each passing screen records 13 fictional writes and 15 targeted read attempts including the dropped read. The extra user actions on the page do not trigger duplicate writes.

These are browser and SQLite checks. They do not establish physical-device compatibility, production identity isolation, remote database concurrency or independent archive custody. Hosted verification uses signed-out reads only. The long fixture refuses public mode. Do not publish a placeholder project, fictional accounts or a local database. The archive exercise remains the first protocol release gate.
