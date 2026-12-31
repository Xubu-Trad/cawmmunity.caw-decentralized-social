# One question without an account

[Public discussion #104](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/104#issuecomment-8243786934) suggested showing one rule at a time. Open `#question-05` from either homepage. Both compare the same two allocations for a single fictional, eligible like on an untransferred post. No transaction, vote, release permission, attendance or participation in recovery is recorded.

## Where to begin

Reading 17.4.17 puts choices before the rule example. The public homepage has a direct link to the Journal and another to the developer guide. Below the artwork a visitor can read a discussion, try a simulated balance, or inspect the proposal. The guide opens with ways to join the conversation, run a local build or check the evidence. There is no required sequence or account to open these pages.

In `entrance.mjs` the first choice follows the artwork in the document itself. On the public site the project, trial limits and open questions come before the comparison. On the guide, local setup, checks and the rules under review come first. The link in the last choice jumps straight to [the like example](https://cawmmunity.tech/#question-05). Shared links and links in the release notes keep working. The comparison starts by explaining that a like here is free and who the stakers are. It shows both amounts before the sources or the draft. It leaves both readings open.

Keep the original reading control and help tools available. The phone Journal reuses the shortcut bar below the feed. Moving it into a closed homepage disclosure would hide those tools in the Journal. The regular home, Journal, Boards and comparison are different views.

## Following a link after the first language choice

Reading 17.4.18 corrects a second layout shift. In WebKit at 375 × 730 the initial fragment could be resolved before the guide switched to Spanish. The translated sections above the fee comparison grew by 484 CSS pixels. Changing fonts could then push the question out of sight. The original [release record](../READING-17417.md) retains the failed run.

When a newcomer confirms a language, the landing code checks for a direct link to the introduction or question. It aligns that section on the next frame and once more if the font is still loading. A pointer, wheel, touch scroll, keyboard action, new fragment or page exit retires pending corrections. Changing the view later only affects a heading still visible before the change. No page is forced back to the example on a normal home visit, while writing a reply or when the reader has already moved on.

Use the same Playwright setup as the browser checks below. On a local build run `node arrival.mjs "$CAW_QUESTIONS" "$OUT" local webkit`. Repeat with an empty output directory and `public` to check the matching live version. The test opens a fresh reader nine times. It samples the heading after the fonts settle and again 400 milliseconds later, without focusing or scrolling to the heading. The six Spanish guide visits vary the pause before changing view. Other cases check both introduction links and the public site’s question.

## Why two amounts?

The [main text](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/4cf410c87dbffa1def5233d2b76cca84082c0922/sources/primary/manifesto-pinned.md#L54-L55) and [fee list](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/4cf410c87dbffa1def5233d2b76cca84082c0922/sources/primary/manifesto-pinned.md#L118) support reading a like as a full tip to the writer. They omit an explicit share. The [appendix](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/4cf410c87dbffa1def5233d2b76cca84082c0922/sources/primary/manifesto-pinned.md#L139) gives an 80/20 split. Both readings cost the same 2,000 test CAW in this comparison. Moving 400 to the staking pool leaves 1,600 for the writer’s name. Assumptions about a sale or an empty pool require separate review. The public Journal remains free.

Use **Compare the sources** for the passages, the numerical comparison and the open trial entry. **All 14 questions** opens the existing reader. The homepage labels follow all 29 interface choices. Non-English wording is preliminary. The older standalone sources page has its own smaller set of languages.

## Reading numbers in different languages

The earlier Spanish prompt said **2.000** but its table used **2,000**. The example now uses the same notation throughout, including when the reader changes language mid-draft. For example, the Spanish table shows **2.000**, **1.600** and **400**. The Persian table shows **۲٬۰۰۰**, **۱٬۶۰۰** and **۴۰۰**. The build checks the translated total before producing the labels for the table. A missing, altered or second amount in the question stops the build. The price and allocations stay fixed in the example. No translation feeds a calculation in the practice wallet or the protocol.

## How the draft works

Open **Draft a reply**. The browser creates a plain text field for up to 1,200 UTF-16 code units, unrelated to the open character rule for posts. Changing language or collapsing the sheet keeps the draft on the same page. Navigating away clears it. Copy it first if you want to keep it. The page never submits or saves the answer. Clipboard permissions can vary. If direct copying is unavailable the text is selected for manual copying. The site does not read your clipboard. A copied answer may remain available outside the page, including to a synced device.

You decide whether to share your own words. The GitHub link opens the public discussion without including any answer in its URL. No one can post as a guest through the draft control. The host and other services may see page requests. Avoid putting identifying details or recovery information into drafts. No deadlines or automated decisions. A public result, trial rule or release needs its own review.

## Reproduction

Start at [the table release](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/ed91c06fcc8ea7e60478434912baf625d6ccee86/sites/common-room/first-light/table) with its matching `build.json` and paired outputs. Use Node 24. In this folder, set `REVISION` to the full website source commit and `CAW_TABLE_PAIR` to the absolute path of that unmodified previous build. Set `CAW_QUESTIONS` to a fresh absolute output path.

~~~sh
node build.mjs "$CAW_TABLE_PAIR" "$CAW_QUESTIONS" "$REVISION" 2026-12-31
node --test --test-concurrency=1 question.test.mjs
~~~

The builder verifies both HTML pages on each domain, one appended script and one appended stylesheet. It leaves the Journal server, table game, three database migrations, illustration bytes and 84 language files untouched. A verification pass decodes each packed public file and compares the bytes to the sources.

For browser checks use the [existing table prerequisites](../table/README.md#reproduction). Set `OUT` to a fresh results folder. Each local run starts a temporary loopback preview with outside services blocked by routing. The local clipboard substitute exercises success and refusal. It never reads or modifies the system clipboard. The optional `public` mode verifies the deployed stamp without sign-in, writes or a clipboard operation. Both modes fill the box with fictional text only.

~~~sh
node browser.mjs "$CAW_QUESTIONS" "$OUT/desktop" local chromium
node browser.mjs "$CAW_QUESTIONS" "$OUT/labels" languages chromium
node browser.mjs "$CAW_QUESTIONS" "$OUT/themes" themes chromium
node browser.mjs "$CAW_QUESTIONS" "$OUT/fox" local firefox
node browser.mjs "$CAW_QUESTIONS" "$OUT/kit" local webkit
~~~

In local and public modes each visit to a shared question link has a separate first visit in a clean browser context. Verify the version, language, visible order, keyboard navigation, practice wallet, fee examples, help panel, setup, receipt, glossary and jump to question 05. The language and theme tests check relative positions and clipping down to 320 pixels. They use the existing theme and reading preferences. The local test also opens the Journal, Boards and General discussion. Screenshots of starting choices use the `-start.png` suffix. The `-home.png` files show the whole first screen. Review both alongside `-card.png`, including right-to-left text and dark and light reading modes.

A direct link to `#question-05` intentionally skips the introduction. Switching between illustrated and plain pages changes the height of the earlier sections. On a narrow screen in Firefox this moved the heading out of view. The page checks once on the next frame if the heading was visible at the time of the change. It leaves the scroll position alone when readers have moved elsewhere. The browser tests check arrival before centering a screenshot, then separately exercise scrolling away from an old fragment.

The first WebKit preview restored an unsent fictional draft with Back even with autocomplete disabled. The field now exists only after opening the sheet. Leaving the page removes it. The test checks the absence of the old control, opens a new one and verifies its value and disabled copy action. Repeat after reload, including an active draft, and after visiting the Journal. Desktop browser emulation cannot certify a physical iPhone or the behavior of keyboards and other applications.

## Keep names and amounts readable at phone width

A 375-pixel Firefox screenshot of Reading 17.4.15 showed a Spanish heading breaking inside a word. A check for horizontal overflow alone missed it. Reading 17.4.16 uses intrinsic table widths, keeps numeric values on one line and reuses the Bengali question’s wording for people who stake. The same changes apply to both sites. Neither reading nor the amounts changed.

Run the following checks on a fresh paired build with the same browser prerequisites as above.

~~~sh
node measure-table.mjs "$CAW_QUESTIONS" "$OUT/edge-widths.json" chromium
node measure-table.mjs "$CAW_QUESTIONS" "$OUT/firefox-widths.json" firefox
node measure-table.mjs "$CAW_QUESTIONS" "$OUT/webkit-widths.json" webkit
~~~

The offline fixture checks both copies of the shipped style, labels and comparison markup before laying out each of the 29 translations at ten widths in two modes. Each case checks table bounds, amounts and line references. Text ranges check internal breaks in Latin, Greek, Hebrew and Cyrillic words. Other scripts have distinct line-breaking rules. These tests do not validate translations, every system font or physical devices. Use the separate `browser.mjs` checks for full pages and controls.
