# Whose words are these?

[Reading 17.4.5 source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/c40ede123ab1d64fac79cb49ba944e700abf627e) · [four observations in #107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8145553366) · [browser and deployment results](results/quotations.json)

The Journal is a hosted public preview. Written posts and comments are public. These changes do not turn a profile into a reserved username, transfer assets, provide a private messaging service or change the [archive exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).

## What changed

* A reCAW in a profile has its own line naming the person who shared it. The writer stays on the post, including in expanded reading.
* My profile opens the signed-in member's timeline. Editing is a separate action. The server resolves the current profile on the request. The browser cannot name another user as the viewer. Guests still get the sign-in invitation.
* A translation keeps quotation lines, blank lines and links in their original positions. It translates eligible text when a local translation is available. Unsupported text can stay in the original language. Switching away from a pending translation must not overwrite a later choice. Language packs are preliminary.
* New quotes insert the source reference in the draft. One small card shows the source writer, an excerpt and up to one available photo. It skips nested quotes. The old editor flattened past quotes and shortened the resulting text. Historical posts are unchanged. Use **Show saved excerpt** to see a recognized old excerpt or open the source to read the complete conversation.

The public read uses at most one extra bound query across the page. Only direct references to older posts in the same board, with the indicated writer, qualify. It takes up to three direct references for each of up to 26 displayed entries. A missing record, changed attribution or unavailable thumbnail must leave the text readable. There is no recursive request chain, HTML supplied by a writer, remote translation call added by the site or request to a linked website to create a preview. A quotation is a pointer to a public post and does not authenticate authorship on a blockchain.

## Deployment and limitations

The guide went live first. Both projects retained public access and their existing configuration. The public pages identified Reading 17.4.5 · First Light · c40ede123a on 28 December 2026. Only the website was published.

| Site | UTC | Published revision | Previous revision for rollback |
| --- | --- | --- | --- |
| [cawmmunity.codes](https://cawmmunity.codes/#changes) | 12:56:55 | v49 `c98783035758105f5d59db408afe15f37e3d3f79` | v48 `8f3379a5fd42aab74813731749454dad53bd5b17` |
| [cawmmunity.tech](https://cawmmunity.tech/#journal) | 13:03:27 | v45 `3c0ed8d62714a5a71576420aff3dacd9860f46dc` | v44 `23b6a0149cc67bdeab5ec0d3744e60577b87c177` |

Both first file checks found 38 matches out of 39. At 12:57:08 UTC the guide's `i18n.js` differed. At 13:03:52 the Journal's `i-social.js` differed. A further Journal homepage request still showed Reading 17.4.4. The first 390px English Edge visit also timed out waiting for the guest bar. The cause is uncertain. The [evidence](results/quotations.json) keeps these observations separate from the successful new runs.

* At 12:57:57 and 13:01:35 for the guide and 13:04:58 and 13:07:56 for the Journal, all 39 selected external assets on each site matched the build. Each peer redirect returned 308. The served HTML included extra inline challenge markup. Script sources and the page policy matched. The browser reported blocked inline scripts. This check cannot establish who supplied that markup.
* 28 public browser cases passed across Edge, Firefox and WebKit GTK, including four WebKit landscape cases. Each of the 12 main Journal contexts checked a quote without a photo and another with one photo. No account was accessed. The public tests never submitted a form.
* On loopback, the profile and quote runs covered 12 cases, 72 fixture writes and 0 guest writes. Long threads returned to within 0 CSS pixels of the starting position in 12 cases. 696 site, language, width and engine combinations were checked separately.
* The offline comparison rejected each first report, the same report repeated as a second observation and a pair with interchanged hosts. The sixty-second separation is a repeatability check for these website measurements. It has no bearing on operator independence or chain finality.

The public checks used fresh browser contexts with read-only access. An earlier report of `chatgpt_account_missing` remains unresolved. These observations do not demonstrate isolation across two physical accounts, prove that sign-in works for a particular provider account or verify native Safari. Guest checks performed zero public writes. Sign-in states, saves, reCAWs, comments, deleted originals and drafts were exercised only with fictional members and a local database. The translated text checks included the built-in word list and a simulated browser translator. No claim of translation quality follows from a layout check.

## Reproduce

Use Node 24, LF endings, the [public build inputs](../inputs/README.md) and Playwright with installed browser engines. Check out the source revision linked above as `source/` in a fresh directory and keep the evidence checkout containing this document next to it as `evidence/`. Where necessary set `CAW_PLAYWRIGHT` to the installed module directory and `CAW_BROWSER` to the matching executable for one engine at a time. The new result readers do not enter the production bundle.

From the directory holding the two checkouts, use an empty output directory.

```sh
set -eu
umask 077
mkdir tests
revision=c40ede123ab1d64fac79cb49ba944e700abf627e
test "$(git -C source rev-parse HEAD)" = "$revision"
r=source/sites/common-room
f="$r/first-light"
e=evidence/sites/common-room/first-light/results
w=$(mktemp -d)
node "$r/transport/reproduce.mjs" "$w/before"
node "$r/lanterns/build.mjs" "$w/before/pair" "$w/night" 54cef3a836741f0147a3e4913348fc06e13038d3
export CAW_BEFORE="$w/night"
node "$f/build.mjs" "$CAW_BEFORE" "$w/pair" "$revision" 2026-12-28
export CAW_TECH="$w/pair/cawmmunity.tech"
node --test --test-concurrency=1 "$f/languages.test.mjs" "$f/notice.test.mjs" \
  "$f/journal.test.mjs" "$f/journal-isolates.test.mjs" "$f/folios.test.mjs"
for engine in chromium webkit firefox; do
  node "$f/journey.mjs" local "$w/pair" "$w/$engine" "$engine"
  for mode in folios widths long; do
    node "$f/journey.mjs" local "$w/pair" "$w/$mode-$engine" "$engine" "$mode"
  done
done
node "$f/results.mjs" "$w/pair" "$w/chromium" "$w/firefox" "$w/webkit"
node "$e/profiles.mjs" "$w/pair" "$w"/folios-*
node "$f/results/controls.mjs" "$w/pair" "$w"/widths-*
node "$f/long-results.mjs" "$w/pair" "$w"/long-*
```

The next commands require ordinary access to the **public websites**. Use an empty browser context with no saved credentials. Keep reports and screenshots local. The script refuses other destinations and does not sign in.

```sh
node "$e/public-quotes.mjs" > tests/guest-links-1745.mjs
for host in codes tech; do
  node "$f/public-files.mjs" "$host" "$w/pair" "$w/$host-1.json"
done
for engine in chromium webkit firefox; do
  node "$f/journey.mjs" codes "$w/pair" "$w/public-codes-$engine" "$engine"
  node tests/guest-links-1745.mjs tech "$w/pair" "$w/public-tech-$engine" "$engine"
done
node "$f/results.mjs" "$w/pair" "$w"/public-*
# Keep the first reports. Use separate filenames for a second observation
# at least 60 seconds after the first one for each site.
for host in codes tech; do
  node "$f/public-files.mjs" "$host" "$w/pair" "$w/$host-2.json"
done
node "$e/public-pair.mjs" "$w/pair" "$w/codes-1.json" "$w/codes-2.json" \
  "$w/tech-1.json" "$w/tech-2.json"
```

The local reports require the exact source revision, complete coverage and the same engine versions within each run. Missing, duplicate and unrelated profile reports were tested separately and refused. To split a slow local run, add one width per invocation and give each output its own new folder. Profile and long-conversation runs use 390, 820, 1440 and 360. Control runs use 320, 390, 820 and 1440. Pass every corresponding folder to the relevant checker.

The example-specific public script prints a copy of the tested guest harness. It checks the structure of two posts chosen by the reporter, without saving their text in this evidence file. Those posts and their photos can change after this observation. If the public examples or release change, report that difference. Do not create a new public post to reproduce a failure.
