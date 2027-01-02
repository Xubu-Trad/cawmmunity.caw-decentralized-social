# Write once and review the breaks

**Priority 1 independent recovery remains on hold / not yet independently witnessed.** No collection, booking, delivery, restart or cutoff. The two archives, outside reference, private comparison route and independent witness still require separate confirmation. This hosted alpha update cannot establish custody, authenticate origin, settle the 14 questions or enable public Sepolia, payments or signing.

## What readers and writers can try

1. In the [Journal](https://cawmmunity.tech/#journal) or a [Board topic](https://cawmmunity.tech/#boards/workshop), choose **Draft a post** as a guest or **Write a post** as a member. You can also reply to an existing post. Write in one box.
2. After 420 characters choose **Review splits**. Each panel shows its part number, text and length. Drag the bar or use the arrow keys or − and + for finer control. A bar appears only where more than one safe cut is possible. **Reset splits** proposes the original breaks again. **Edit text** keeps the draft.
3. **Approve splits** enables the regular publish or reply button. Review the destination and attachments before using that button. Editing the draft, a caption or an attachment invalidates approval. Approval alone sends nothing. A guest can only **Approve preview**. Copy a guest draft before signing in or reloading.
4. The result has one address, one author and a single conversation. **Read more** opens the text without part labels or artificial line breaks. Reactions apply to the whole post. Replies stay under their actual parent. Older messages keep their own addresses. We never infer that two earlier posts were meant to be joined.

All of this is public, including Whispers. Keep names you want private, recovery data, keys and other sensitive details out of posts and attachments. This change does not send text to a new service. The practice wallet, game, private-message mock-up and 420-character question drafts stay separate.

## What is being tested

- Each part has 1–420 Unicode code points and at least one non-whitespace character. The existing alpha counts code points. An emoji made from several code points may count as several. Breaks use the browser’s grapheme boundaries and the server checks them again. A browser missing the required capability can still write short posts. Users keep the original text if a proposed division fails.
- The editor prefers fewer parts first, then nearby paragraph, sentence and word boundaries. It preserves whitespace for joined posts. A long draft that would require a blank part, a grapheme larger than one part or more than twelve parts is refused without truncation. The maximum is 5,040 code points, possibly fewer if a safe division is impossible.
- Twelve parts is the hosted profile’s existing per-minute allowance. A two-part post uses two slots. Recent messages can temporarily leave fewer slots available. Retry after the indicated delay with the same draft. The editor does not publish automatically or retry in the background.
- The same signed-in browser context is required for both actions. Ordinary `publish` retains its 420 limit. `publishThread` takes an approved array of parts. The server rejects conflicting bodies and invalid or oversized arrays. A client flag alone cannot prove that a person reviewed the text. There is no new permission or privileged role.
- A single conditional insert stores the approved text once, the part sizes, the original user and board, any reply target and the same media allowance as a short post. There is no series of requests to interrupt. An identical ticket replay is harmless. Changed content, changed split positions, or a changed destination on a used ticket cause a conflict. A fresh composition is a new ticket.
- An owner export includes `partSizes` for joined posts. Split the returned `body` by code points using those sizes to reproduce the approved breaks. Individual deletion clears the text, media and original positions while retaining only a zero per slot for rate accounting. Profile erasure also clears that field. A public reader receives the joined text. Export is a record of website activity, never an authenticated protocol archive.
- This is a display and storage convention on the hosted alpha. The manifesto’s per-action limit, definition of character, fee per action, allocation, public history and transfer behavior still require agreement. No protocol action, real wallet or on-chain thread is produced here.

## Reproduce without an account

Node.js 24, a clean checkout and the checked-in text fixtures suffice for the segmentation and catalogue tests. They make no network requests.

~~~sh
d=sites/common-room/first-light/continuous
node --test "$d/segments.test.mjs"
~~~

For the server and browser checks, use separate disposable copies of the two unmodified Reading 17.4.20 source trees. The hosted trees and their original licensed artwork are not bundled here. A changed input stops the transform. Do not copy provider access, project repository metadata or real databases. Keep only the source files, the applicable original migrations and the local build manifest. The verification script compares the entire public folder and original bindings. It prints only digests and counts.

~~~sh
# From this review revision. OLD_TECH, OLD_CODES and PAIR are local directories.
# PAIR contains fresh source copies in cawmmunity.tech and cawmmunity.codes.
rev=$(git rev-parse HEAD)
for site in codes tech; do
  dir="$PAIR/cawmmunity.$site"
  node "$d/build.mjs" "$dir" "$site" "$rev" || exit 1
  (cd "$dir" && node build-worker.mjs "cawmmunity.$site") || exit 1
done
node "$d/check.mjs" "$OLD_TECH" "$OLD_CODES" "$PAIR" "$rev" || exit 1
export CAW_TECH="$PAIR/cawmmunity.tech" CAW_CODES="$PAIR/cawmmunity.codes"
node --test --test-concurrency=1 "$d/segments.test.mjs" "$d/joined.test.mjs" \
  "$d/../threads.test.mjs" "$d/../journal.test.mjs" "$d/../journal-isolates.test.mjs" \
  "$d/../streams.test.mjs" "$d/../visit.test.mjs" "$d/../folios.test.mjs"
~~~

The browser driver accepts Playwright through `CAW_PLAYWRIGHT` and an optional browser executable through `CAW_BROWSER`. The local server binds to loopback, uses invented members in a disposable SQLite database and blocks outside requests. Public mode accepts only the tested release revision and ordinary signed-out reads. It refuses sign-in and all write requests. It keeps local screenshots of the guides and the guest’s own test text. Do not use an existing browser profile.

~~~sh
node "$d/browser.mjs" "$PAIR" local-check local chromium
node "$d/browser.mjs" "$PAIR" languages-check languages chromium
# Optional after publication only. A public visit reveals network metadata to the host.
node "$d/browser.mjs" "$rev" public-check public chromium
~~~

Repeat with Firefox or WebKit if available. Browser dimensions emulate devices. A Linux WebKit result cannot establish behavior on a physical iPhone. The language controls are drafts. A layout check cannot confirm that every translation sounds natural.

## Release and recovery limits

Reading 17.4.21 builds on the exact [Reading 17.4.20 guide](../newcomers). The teaching site starts with the like example. Its English practice walkthrough is labeled separately from the shared public Journal. The optional language and practice receipt study in #138 is outside this release. Only the Journal site changes its write path. Its sole new migration adds a nullable column to the existing table. If the update must be rolled back, restore the previous application versions, .codes v64 and .tech v60. Keep the database, the new column, existing files and access intact. A previous application can read the joined body but cannot expose the new split metadata on export or account for all twelve slots. Never replace the database or use a destructive down migration.
