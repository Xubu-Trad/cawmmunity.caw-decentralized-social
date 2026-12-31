# Reading 17.4.17 · Where to begin

31 December 2026 UTC · [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/4345ed46988082f823810bb44fee7a033208d2e3/sites/common-room/first-light/question) · [Measured results](question/reading-17417.json)

On [the public homepage](https://cawmmunity.tech/#welcome), start with a conversation, try a practice name or check the proposal. [The guide](https://cawmmunity.codes/#quickstart) offers public discussion, local setup and verification. Each is a separate choice. Neither site requires a wallet.

The [position measurements](question/reading-17417.json) compare a local copy of 17.4.16 with the public 17.4.17 in Edge. At 390 × 844, the start of **Where to begin** moved from 1,705 to 920 CSS pixels from the top, almost one screen earlier. On the 1,366 × 880 desktop it moved from 1,327 to 836 pixels. Both comparisons used English, Moonlit Vale and the same browser. A different font or language may change the distances.

The [like example](https://cawmmunity.tech/#question-05) follows the project overview and status. A link to the example still goes straight there. A public Journal like is free. The comparison defines stakers, asks who would receive a proposed 2,000 test CAW, and puts the two readings side by side. In one reading of the main text, the writer receives all 2,000 because the text omits a split. The appendix gives the writer 1,600 and stakers 400. This example assumes an untransferred name and an eligible stake. See the [pinned passages](question/README.md#why-two-amounts). The links to the sources and the optional draft follow both readings. Copy the draft to keep it. The page never sends a response. All 14 questions are open.

## Publication

| Domain | Version | Sites source | Published UTC | Worker bytes | Rollback |
|---|---:|---|---|---:|---:|
| cawmmunity.codes | 61 | `b0043eb4209441bb348ad57ce98b8473a39274e7` | 05:44:27 | 33276149 | 60 |
| cawmmunity.tech | 57 | `62171df2a59c27d79d63e6e8bea229590b00b564` | 05:44:57 | 33410617 | 56 |

The guide went first. Both sites kept public access. The staged comparison allowed only the worker, two HTML files, the stylesheet and the client bundle. Each site kept all 837 WebP files. The Journal server, data binding, migrations, sign-in and Hold’em logic stayed in place. [Previous release](READING-17416.md).

## Reproduce the checks

From [the question directory](question/README.md), use Node 24 and run `node review-home.mjs` to compare the live version, navigation order, main element, CSS, client script and redirects against [the release hashes](question/front-pages.json). Four read-only requests per site. The checker stops on a version change and returns a nonzero status for any full HTML difference. Both main elements, styles and client scripts matched at publication. The full HTML differed outside the main element on cawmmunity.codes and cawmmunity.tech. A full file match cannot be claimed for those responses.

The strict comparison returned status 2. A [separate comparison](question/delivery-check.mjs) found one additional inline script in each response. Its markers include the [Cloudflare challenge path](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/javascript-detections/). Removing just that tag from each in-memory copy gave exactly the expected full HTML digest. The second check reads the text without executing it and does not change either published page. This identifies a delivery difference, without authenticating the added code or certifying its safety. Run `node delivery-check.mjs` in the same directory. Results are observations at the time of the request.

The stamped build passed 132 tests. In Edge, Firefox and Linux WebKit the local browser tests opened each site from scratch and from a shared link. On narrow screens Firefox could lose the question when Plain mode shortened the earlier page. The page now checks the visible heading once after the switch, and skips this correction if the reader left the heading. The arrival check runs before positioning a screenshot.

* On a local copy, Edge checked 58 translated pages and 42 theme views across the pair. Each engine checked 29 translations at ten widths in two reading modes, for 1,740 label checks. Draft translations still need review.
* On the public sites, 70 of the 72 planned signed-out visits passed in the first run. There were 23 fresh homepages, 23 shared links with the heading visible on arrival and 24 checks of game access, guide links or practice play. Linux WebKit at 375 × 730 on the Spanish guide with Plain Light left a heading partly below the viewport after 4.5 seconds. That shared link failed and stopped its paired fresh visit. Keep this result with the follow-up.
* Nine further journeys followed public homepage → developer guide → Journal in English, Japanese and Persian. Each used a fresh context and retained the selected language. Repeat with `node cross-entrance.mjs "$CAW_QUESTIONS" "$OUT" public chromium` and use separate output folders for firefox and webkit. No sign-ins or site writes were allowed. Phone and tablet dimensions are emulated. No physical Safari or Android result is claimed.

The first cross-domain run timed out on a combined page condition. Separating the checks let the English path finish. A phone test then stopped before the guide because the check looked for the literal local filename. The corrected check uses the actual navigation control and verifies the domain, release, language and final Journal route separately. This change was confined to the test.

In six fresh 375 × 730 Spanish guide visits, four ended with the heading starting 720 pixels down the screen. The trace showed a 484-pixel shift when translated content above it grew. The heading moved again as the Plain view font loaded. Waiting before the style change did not prevent the shift. The page needs a separate fix after the language choice.

## Social and protocol boundaries

In [Journal](https://cawmmunity.tech/#journal) or Explore, open **♠ Hold’em**. On phones select **Table chat**. Two fictional members on an isolated copy exchanged messages, completed a hand and started another. Live member pairing remains unverified. The [host](table/README.md) can see cards and chat. Use play chips only and never share recovery information at the table.

[Independent recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is still on hold. There is no witnessed return, independently established recent checkpoint, public Sepolia deployment or real-fund activation.
