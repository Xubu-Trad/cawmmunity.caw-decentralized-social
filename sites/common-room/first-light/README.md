# First Light

Reading 17.4.1 builds on [Night Gallery](../lanterns/README.md) and the December 27 recovery notice. [Reading 17.4](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/d8e1620d84055bf64cfcfdc19b9c3db3e7871afc) shipped to both sites on 27 December. In a live WebKit check the same Persian file arrived twice when a visitor confirmed just before the preview appeared. The 17.4.1 change shares the checked bytes through that last repaint. The regression test holds the frame until the confirmation arrives. No protocol rules change here. The [independent archive exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) still needs separate custodians and a witnessed recovery. Public Sepolia remains blocked. The practice wallet has fictional balances and no signing or connection to a wallet.

## What to check

* [Journal storage and reactions, #114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114). The website limit is **16 MiB per profile**, measured in bytes of active attachment and description JSON across all posts and replies. That includes base64, metadata and encoding overhead. A portrait has its own smaller, replaceable slot. The existing per-request and posting-rate limits still apply. Profiles above the limit retain their posts and can still publish text. Removing a post releases its media and clears its reactions. This bounds one profile, not the combined size of the database.
* The database tests use invented users and temporary, in-memory data. Try a pair of concurrent uploads with space for only one, a retry of the same request, a changed draft using the same ticket, and a reply to a removed parent. A profile cannot add a reaction to its own post. No historical posts or reactions are bulk edited.
* Photo revalidation is private. Each conditional request must find a live row before it can return 304. Removing a post must give 404 even with the old tag. Session and account responses remain uncached. A visitor can always retain a copy of public material.
* [First visit, #107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107). Check signed-out and signed-in states, the explicit second click to sign in, no replay of an action after sign-in, and a visible path to the practice wallet. Retry guidance for the account picker is a suggestion. Only the identity provider can determine eligibility.
* The main reader carries English and board search terms. A non-English choice loads one pinned same-origin translation. A missing file or a later choice must not overwrite the current selection. The board guides and interface translations are drafts. The test covers interface strings, not automatic translation of people's posts.

## A small first download

The default reader keeps the English messages and multilingual board search terms. Choosing another language requests a versioned JSON file on the current site. The request omits credentials and the referring URL. A server can still see a request for that language. No post, name or draft goes into it. The reader checks the file size, type, digest and structure before applying it. Each file is a complete set of interface messages. A failed switch leaves the previous choice in place. Press Escape to dismiss the picker.

The guide now allows same-origin language requests in its connection policy, including the copy of the guide on the Journal site. The prior destinations and script restrictions stay in force. The build checks this change, the 829 existing images per site, the worker contents, the pinned Journal source and both unchanged migrations. No account history, authentication tokens, database records or hosting credentials belong in this build.

## Reproduce

Start in a clean checkout with LF endings, Node 24 and the [earlier public build requirements](../inputs/README.md). The browser exercise needs the Playwright JS package and the installed browser engines. To use an existing installation, set `CAW_PLAYWRIGHT` to the absolute path to its package directory. Leave `CAW_BROWSER` unset unless testing a particular executable of the selected engine. For the byte-for-byte release use its source commit, even after later evidence updates.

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
node --test "$f/languages.test.mjs" "$f/notice.test.mjs"
node "$f/build.mjs" "$CAW_BEFORE" "$w/first" "$revision" 2026-12-27
export CAW_TECH="$w/first/cawmmunity.tech"
node --test "$f/journal.test.mjs"
for engine in chromium webkit firefox; do
  node "$f/journey.mjs" local "$w/first" "$w/$engine" "$engine"
done
```

Use a new output directory each time. The build reads the pinned 17.3 files, restores the December 27 status notice, checks both published input digests and creates **offline placeholders**. Never publish the placeholders. The local browser check starts a loopback-only server with a disposable, in-memory database. It uses fictional profiles and verifies the two browser contexts, a second tab, reactions, cancellation, image posting, a reply, topic boundaries and sign-out. It does not exercise a live identity provider.

When the same version is actually public, replace `local` with `codes` or `tech` and use a new output folder to compare each public site with the selected revision. The public check blocks non-GET traffic, sign-in, and requests outside that site. Captures of Journal conversations are limited to local fixtures. Browser sizes and engines are recorded separately from tests on real devices.


The test measures the four frame insets, the Explore control relative to its own illustration, the screen width and the default placement. Chromium and Firefox resize an open viewport and restore it. The Linux WebKit run opens separate portrait and landscape touch contexts. In GTK WebKit 26 mobile emulation, resizing an open window left even a blank page's CSS viewport one orientation behind. Its screenshot API also inserted an inline style, so that run checks the page without taking screenshots or broadening the policy. Physical Safari still needs its own check.

The switch test changes one word in a language asset without changing its shape or length. An expected WebKit network rejection is accepted only for the exact modified loopback URL during this one test. A page error, unhandled rejection or policy violation fails the check. A later missing translation leaves the previously confirmed choice in place. Repeated Persian reloads exercise the transition between the two writing directions.

After deployment, `node "$f/public-files.mjs" codes "$w/first" "$w/codes-live.json"` checks the canonical page, the exact permanent redirect from the peer alias and the 34 changed files on the guide. Repeat with `tech` and a fresh report filename. It records changes made in transit to the HTML separately from the file digest checks. Never use the live sites as a write-test target.

The storage and reaction rules are reversible website alpha choices. They do not settle any of the [open protocol decisions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/main/docs/ROADMAP.md). If your results differ, include the source revision, site, browser and the first failing step. Please leave out account details and private logs.
