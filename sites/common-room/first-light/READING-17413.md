# Reading 17.4.13 · Replies and translation

30 December 2026 UTC · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/1cf95d0da1fd974e4563a97fe548ad5b7130b626/sites/common-room/first-light) · [Release record](reading-17413.json)

Open [Latest in the Journal](https://cawmmunity.tech/#journal). A post and the replies to it now take one place in the feed. Choose **Replies** below the post to open or close the conversation. **Reply** still lets you write. The count includes replies to replies. For example, #20 shows two replies and #22 points back to #21. A new reply brings the conversation back to the top once.

Open **Translate** on the post or reply. Check the original language, choose a different destination, then select **Translate** or **Download & translate**. English to Japanese offered 40 MB and Japanese to English offered 41 MB on the first visit. The site requests language files by their digest. Text stays on the reader’s device in this path. **Show original** restores the author’s words. Machine translation can get the meaning wrong. Supported pairs depend on the local packs and the browser. If detection misses, select the original language manually.

| Public website | Live version | Previous version | Worker bytes |
| --- | --- | --- | --- |
| [Guide](https://cawmmunity.codes/) | 57 | 56 | 33,182,689 |
| [Journal](https://cawmmunity.tech/#journal) | 53 | 52 | 33,302,666 |

The guide went live first. Both projects kept their public audience, artwork, authentication and database bindings. The Journal read handler changed. Posting, account checks and database migrations stayed intact. No records were rewritten. Older clients retain the previous read format until they refresh.

## What the feed groups

- Existing and future replies use their stored parent links. Independent posts, quotes and shares keep their own entries. We never guess parentage from text, author or timing.
- Apply the current topic and reader filters first. A surviving reply whose parent is missing, removed or outside the view stays visible. A profile or personal view cannot pull in unrelated writing through a reply link.
- Group eligible replies before paging. The most recent action orders conversations. The open branch loads oldest first in groups of 25, retaining immediate parent links. The read checks board, parent, depth, cut-off, counts and viewer before appending. An inconsistent page can be refreshed. Direct links still open their own discussions.
- Search and saved-item controls work on loaded posts and replies. Expand a conversation to load its replies. Reopening it keeps the current translation and does not duplicate a row.

## What was verified

- 103 local tests passed. The six conversation tests cover new and legacy rows, ordering, page boundaries, 72 levels, missing parents, filtered views and invalid requests. All 29 local transport checks passed.
- Twelve local browser cases included signed-in simulations with fictional data. The longer example covered 56 replies, 50 board posts, interruption and retry. A separate trial rejected a truncated language file and recovered on retry. One early local Japanese-to-English attempt stopped after four file reads. Its cause remains unknown. The final local and public checks passed.
- Twelve signed-out public cases ran in Edge 159 on Windows, with zero writes. Both sites passed English 390 and 1440 px, Japanese 820 px and right-to-left Persian 360 px. On the Journal, #20 opened with Enter, #21 and #22 each appeared once, the reply could be expanded, and search reopened a closed conversation. All 19 guide presets remained available.
- Four of those cases used real language files. At 390 and 1440 px, #21 rendered in Japanese and returned to English. The Japanese reply #14 rendered in English, kept the link to #13 and restored the original. The reverse translation survived reload without another download. Language-file requests were checked for explicit choice, expected paths, empty request bodies and absence of credentials. The checks do not certify translation accuracy.
- Both public domains and their hosting addresses returned HTTP 200. The homepages matched the build apart from one additional inline script matching the existing challenge markers. The browser reported blocked inline execution. The markers alone cannot identify its source. All eight tested scripts and styles matched the release bytes. Physical Safari and live account flows were not exercised.

## All public entries at the time of the check

At 21:11 UTC the [read-only comparison](public-folds.mjs) found 19 public entries across three populated boards. Eleven top-level cards and eight replies in five conversations accounted for every entry exactly once. The program compared the older flat view with every expanded branch, checked the immediate parent, depth, topic and order, then repeated the original read. It sent 16 public GET requests and no writes. The saved result contains only totals. Later activity can change the counts.

From the directory containing this note, run `node public-folds.mjs` with Node 24. It stops on a changed view or before exceeding 64 requests. Run it only against a release that still supports both public views.

## Additional browser checks

Fourteen more signed-out cases passed, bringing the total to 26, with zero public writes. Firefox 146.0.1 covered the same four sizes on each domain. Linux WebKit 26.0 covered all four Journal sizes and translated both ways at 390 px. The six real translation cases are included in the 26.

Firefox initially reported a height of 43.999969 px by subtracting two remote coordinates. The check now measures the rendered width and height inside the page and requires both to be at least 44 CSS pixels. In all eight additional Journal layouts, Replies measured 44 px high and Download & translate measured 46 px high. Only the check changed.

The Linux test environment produced temporary WebKit crash dumps during the run window. The page assertions passed. The cause of the process exits remains unconfirmed. These checks do not establish browser stability or physical iPhone or Safari behavior.

## Saving browser evidence on a full disk

The later [test runner](journey.mjs) saves progress in `browser.partial.json` in a new private directory. It writes a separate file, flushes it and checks every byte before replacing the prior progress. Only after browser shutdown does it create `browser.json` and check it again. This requires local hard-link support. Never rely on the filename alone. Accept a result only on a successful run and a complete, readable report with the expected cases. A process or power interruption after linking may leave a file without a confirmed result. Keep the failed attempt separate and use a fresh output directory for any retry.

The original release had 103 tests. All 107 passed after adding four [report checks](browser-report.test.mjs), including short writes, low space, failed replacement, bad readback and existing output. Run `node --test browser-report.test.mjs` with Node 24. The four checks passed on Windows and Linux. A separate offline Linux run on a disposable 1 MiB memory filesystem returned ENOSPC on both a progress update and a final save with 2 MiB of fictional text. Each time the preceding report still matched byte for byte and the final file was absent. A smaller retry completed and reopened correctly.

The revised runner repeated the eight Edge views on a local pair and on the public sites. All reports reopened with the expected rows. The repeated views are excluded from the 26 cases above. The [additional evidence](browser-save-checks.json) records test results only. This change does not modify the deployed sites, Journal storage, recovery instructions or custody evidence.

## Retry a damaged language download

An English reply in a collapsed local conversation needs five files to render in Japanese. The [translation check](translate-thread.mjs) exercises two failures on the last file. In both cases the server appears to succeed with HTTP 200. One response has only eight bytes. The other has the full expected length with incorrect bytes. Only a disposable loopback test can substitute a response. The live reader and the language files are unchanged.

| Fresh local browser | Short file, 390 px | Wrong contents, 1440 px | Unmodified, 390 px |
| --- | --- | --- | --- |
| Windows Edge | Passed | Passed | Passed |
| Linux Firefox | Passed | Passed | Passed |
| Linux WebKit | Passed | Passed | Passed |

Each of the six interrupted cases kept the original reply readable and both language choices selected. Choosing retry requested only file five, reused the first four and rendered Japanese. Switching to the original and back, then closing and reopening the thread, preserved the result. The three controls each read five files. All nine checks recorded zero site writes. These local cases are separate from the 26 signed-out public checks.

An earlier local WebKit attempt stopped after five HTTP 200 responses. A clean repeat of the eight layouts followed by the translation passed, as did the isolated retries. The original cause is unknown. The injected errors demonstrate retry behavior only. They do not explain that earlier failure. No physical Safari device was tested.

Use a new output folder for each case, with the local prerequisites below. For a different browser, choose its installed Playwright engine and executable.

```sh
node journey.mjs local "$PAIR" "$OUT/short" chromium translate-thread 390 short
node journey.mjs local "$PAIR" "$OUT/changed" chromium translate-thread 1440 changed
node journey.mjs local "$PAIR" "$OUT/normal" chromium translate-thread 390
```

Expect `retry.reused` to equal 4 and `retry.requestsAfterRetry` to equal 1 in each interrupted report. The control has no retry field. The checks stop if the original disappears, any unrequested language file is fetched, or post text or credentials enter a language request.

## Repeat the checks

Use Node 24 and the [paired build prerequisites](README.md) for the pinned Reading 17.3 input. From this directory, set CAW_BEFORE to that pair, PAIR to a new build directory and OUT to a fresh evidence directory. Set CAW_PLAYWRIGHT and CAW_BROWSER to the installed Playwright module and Chromium executable if needed. For the offline translation checks, set CAW_LANGUAGE_FILES to the verified local language-file directory. Keep all writes on the disposable local pair.

```sh
node build.mjs "$CAW_BEFORE" "$PAIR" 1cf95d0da1fd974e4563a97fe548ad5b7130b626 2026-12-30
export CAW_TECH="$PAIR/cawmmunity.tech"
node --test --test-concurrency=1 --test-timeout=90000 *.test.mjs
node journey.mjs local "$PAIR" "$OUT/local" chromium threads
node journey.mjs local "$PAIR" "$OUT/long" chromium long 390
node journey.mjs local "$PAIR" "$OUT/folios" chromium folios 390
node journey.mjs local "$PAIR" "$OUT/streams" chromium streams 390
node journey.mjs local "$PAIR" "$OUT/translation" chromium translate-thread 390
node journey.mjs codes "$PAIR" "$OUT/guide" chromium threads
node journey.mjs tech "$PAIR" "$OUT/journal" chromium threads
node journey.mjs tech "$PAIR" "$OUT/to-ja" chromium translate-thread 390
node journey.mjs tech "$PAIR" "$OUT/to-en" chromium read-reply 390 13 14
node journey.mjs tech "$PAIR" "$OUT/wide-to-ja" chromium translate-thread 1440
node journey.mjs tech "$PAIR" "$OUT/wide-to-en" chromium read-reply 1440 13 14
node journey.mjs codes "$PAIR" "$OUT/ff-guide" firefox threads
node journey.mjs tech "$PAIR" "$OUT/ff-journal" firefox threads
node journey.mjs tech "$PAIR" "$OUT/wk-journal" webkit threads
node journey.mjs tech "$PAIR" "$OUT/wk-to-ja" webkit translate-thread 390
node journey.mjs tech "$PAIR" "$OUT/wk-to-en" webkit read-reply 390 13 14
```

Public checks depend on the named public examples remaining visible, the version still being served and the language files being available. These checks establish website behavior only. [Independent archive custody and witnessed recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remain unconfirmed. There is no new collection window, authenticated starting checkpoint, public Sepolia deployment or real-fund activation.
