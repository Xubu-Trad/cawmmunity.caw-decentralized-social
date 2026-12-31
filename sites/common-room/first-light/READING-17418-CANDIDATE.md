# Reading 17.4.18 · Candidate for both websites

31 December 2026 UTC · **Local checks only.** [Source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/184f5ac48a041ba8b53359d74ebba5b74f4b6c2c/sites/common-room/first-light/question) · [Measurements and file hashes](question/reading-17418-local.json)

The [public site](https://cawmmunity.tech/) and [guide](https://cawmmunity.codes/) still serve [17.4.17](READING-17417.md) at the time of these checks. The guide is version 61 and the Journal site is version 57. The corrected build has no saved hosting version. The public file checks still point to the published reading.

## What changed

1. On a 375 × 730 screen, opening the shared guide link and then choosing Spanish and Plain Light could leave the question heading at the bottom edge. The translated sections above it grew as the page loaded. [The correction](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/4c49c7e0eebfe6ba0397bbbbc40aa46c3f77f6af) keeps the destination in view as the first language and fonts load. It stops when you start reading elsewhere, editing or navigating. A regular visit still begins at the top.
2. The Spanish question used **2.000** while the table used **2,000**. Both now read **2.000** in Spanish. [The number check](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/184f5ac48a041ba8b53359d74ebba5b74f4b6c2c) covers the six formats in the 29 languages, including Persian, Arabic and Bengali. It stops a build with a second amount, an altered amount or no amount in the question.

Likes in the public Journal are free. Both interpretations of the proposed fee stay open. In one, the writer would get all 2,000 test CAW. In the other, 1,600 would go to the writer and 400 to stakers. See the [source passages and assumptions](question/README.md#why-two-amounts). The drafts stay on the page. The practice balance, real money and contract state are untouched.

## What passed on the published reading

In the [first run](READING-17417.md) 70 of 72 planned signed-out visits passed. The direct Spanish guide link failed in WebKit, so the following ordinary first visit did not run. We ran that case separately, starting from the homepage in a clean WebKit session. Architecture, verification, glossary, sources and the link to the question worked, with no site writes. That brings coverage to **71 passing cases out of 72**. The separate visit does not correct or replace the earlier direct-link failure.

To check that path, start at [the guide](https://cawmmunity.codes/?theme=punk) at 375 × 730. Choose Spanish and Plain Light. In the introduction, try the setup, checks, glossary and source links. Follow the question from the introduction. Separately, open [the same page with a direct link](https://cawmmunity.codes/?theme=punk#question-05) in a new session. Choose the same language and view without scrolling. A heading below the usable viewport is a failure. Until the correction is live, scroll down or open the example from the introduction.

In [eight additional visits](question/reading-17417-keyboard.json), Edge followed 104 keyboard stops on the public websites in English, Japanese, Spanish and Persian. The guide adds a reading button between the glossary and the Journal. The [test](question/first-keyboard.mjs) covers that control, destination order, focus outlines, heading and table labels, and opening and closing the draft. No data was entered or submitted. This checks keyboard use in one browser and leaves physical devices and screen readers open.

With Playwright and a compatible Chromium installed, run the following command from this directory while 17.4.17 is still live. It reads the two public sites and refuses a different release. Set CAW_BROWSER for a specific browser executable.

```sh
node question/first-keyboard.mjs 17.4.17 fresh-keyboard-checks.json chromium
```

## A separate page for sharing

The [feedback in #107](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8246366016) concerned a first-visit language overlay and hesitation about sharing a site with game links. The [standalone English and Japanese drafts and portable reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/abcc5f1dd1883cf37b44551bc1ce11bc658e79f9/sites/common-room/first-light/question/read/README.md) are available on GitHub. The file opens without a language prompt or a link to the game. This does not change either site's launchers. The six file tests and 116 offline browser combinations are separate from the hosted and candidate checks.

## Reproduce the candidate locally

Follow the [build and browser instructions](question/README.md#reproduction) at revision `184f5ac48a041ba8b53359d74ebba5b74f4b6c2c`. Use an empty output directory and a different results directory per run. The [link test](question/arrival.mjs) measures the heading after fonts settle and again after 400 milliseconds. Run it in local mode. Keep [the live file checks](question/front-pages.json) unchanged until publication.

* The full run passed 136 automated tests, including 14 for the comparison and 15 for the table game. The local server check covered 29 responses with zero reported issues.
* Edge, Firefox and Linux WebKit passed 24 ordinary first visits, 24 direct visits and 27 further checks of timing and language selection. All 1,740 table layouts passed the bounds and word-break checks described in [the test notes](question/README.md#keep-names-and-amounts-readable-at-phone-width).
* Edge checked 29 languages on each website at 320 pixels and all 19 illustrated presets and two plain modes per site. Translated wording remains preliminary.
* After a local test process ran out of memory, an isolated rerun with two fictional members completed. They exchanged chat messages both ways, reopened the table, finished a hand and started another. Live two-member play, physical Safari and physical Android remain unverified. The host can see cards and chat. Keep recovery information out of the game.

Compared with the published 17.4.17 build, only version labels and the part of the application script for the example changed. The other 985 public files on the guide and 986 on the Journal site were identical, including all 837 WebP images per site. The generated server packages were checked separately. No database, migration, sign-in, account or game rule changed.

[Independent recovery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is still on hold. This website test establishes no outside custody, authenticated checkpoint, trial agreement or protocol release. Public Sepolia and real payments remain off.
