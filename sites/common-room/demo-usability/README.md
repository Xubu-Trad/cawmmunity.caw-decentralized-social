# Journal usability demo (optional)

A tester's notes from using the public Journal, turned into twenty small, separate changes. Each one is its own file in `items/` and its own commit, so you can take any of them, change them, or ignore them all.

The edits are applied to an already built Reading 17.3 pair, because the release builder layers frozen inputs. If you adopt one, please port it to the reviewed source (`night-watch/desk.js`, `night-watch/journal.js`, `access/messages/*.json` and so on). These are demo patches, not a release.

| Item | What the tester ran into | Change |
| --- | --- | --- |
| `format-buttons` | B / I with nothing selected inserted `****` / `__`, which then showed literally | Insert the button's label as a selected placeholder, so typing replaces it |
| `reply-label` | "Reply publicly" suggests there is a private reply | "Reply" (en and ja only) |
| `quiet-preview` | "Preview text" is the same filled green as Reply | Outlined secondary button |
| `reply-count` | "Reply 0" reads as a button and a count at once | Existing bubble icon plus the number, word kept for screen readers |
| `single-quote` | Quoting a quote copied the inner quote, and a second press inserted it again | Quote the post's own words only, once per draft |
| `photo-height` | A single photo filled most of the screen | Cap at min(360px, 45vh), the enlarge button still opens it |
| `italic-japanese` | `テスト_斜体_` and `TES_斜体_` never became italic, because any letter before `_` was treated as snake_case | I inserts `*...*` and a single `*` pair is italic; `_` keeps the snake_case rule only after ASCII letters, digits and `_` |
| `translate-panel` | The translation panel offered "Translate" on posts already in the reader's language, and "Translate" next to "Download language pack" when only the download could work | No panel for a same-language post (local script guess, no model); only Download when the pack is missing; no buttons when the chosen source equals the display language; label shortened to "Download" |
| `preview-no-menu` | The post preview had a menu to switch to reCAW and notification looks, which read like real actions | The composer previews the post only |
| `preview-by-send` | Preview sat in its own row under the composer, next to Cancel | Preview sits right before Post / Reply; the pair wraps together on narrow screens |
| `cancel-to-close` | A lone Cancel under the composer was easy to hit by mistake | Cancel is dropped; the dialog's top-right close button does the same and is named "Cancel" while the composer is open (the draft stays in the tab either way) |
| `recaw-mark` | On a profile, reCAWed posts looked like the person's own | A post by someone else on a profile shows "↻ @name · reCAW" |
| `journal-tabs` | "General" opened the board page without the Journal tabs, and "Samples" showed only its own sample tabs, so there was no tab back to Latest | The Journal tabs stay on General and above the sample tabs (Following / My profile are not shown on the sample pages) |
| `steady-header` | Pressing "Simple" moved the header controls: the label changed width, a light/dark button appeared, and the site menu took `margin-inline-start:auto` | Light/dark keeps its slot (invisible until simple mode), the toggle always says "Simple" with a ring and `aria-pressed` when on, and the menu no longer pushes the controls |
| `shade-in-theme` | With the light/dark slot kept, the illustrated header showed an empty gap that looked like a missing icon | Light/dark moves into the Theme dialog and shows only in the simple view; the header holds Language, Theme and Simple |
| `preview-toggle` | "Back to editing" under the preview only closed it | Preview closes from the same button (ringed while open) or a small Close next to the preview heading, which stays reachable on a phone when a long post pushes the buttons off screen; the cursor returns to the text box |
| `guest-actions` | Signed out, Like / reCAW looked like buttons but did nothing | Links to sign-in (or profile) with a short reason (en and ja only) |
| `samples-layout` | The sample pages had "About this example" on the right, a taller banner and their own width, so the frame jumped when switching tabs; a hovered tab was underlined like the selected one | Same grid as the other tabs (about box on the left, collapsed on phones), same banner and tab position; hover only brightens the text |
| `sign-in-buttons` | "Sign in to post" looked like a heading and "Sign in with ChatGPT" was pale on its card | Both are filled pill buttons with dark text; "Sign in to post" still opens the notice before sign-in |
| `guest-to-notice` | `guest-actions` sent Like / reCAW straight to sign-in, skipping the notice about what ChatGPT may share | They open that notice and move to it; if it is missing, they still go to sign-in |

Translation was checked for real by the tester in Chrome on Windows (an English post, Download, then translated). Edge was not checked.

## Try it

From a clean checkout of this branch, build the pair as in [the lanterns reproduction](../lanterns/README.md), then:

```bash
node sites/common-room/demo-usability/apply.mjs "$w/pair"                # all items
node sites/common-room/demo-usability/apply.mjs "$w/pair" reply-label    # just one
node sites/clear-light/preview.mjs "$w/pair" 34803 tech
```

Open `http://127.0.0.1:34803/`. Sign in with a fictional profile from the local chooser. Only the fictional local preview was used, with no hosted site, account or database.

Checked by hand in the desktop app's Chromium pane, in Japanese, at 1211 px wide. No other browsers or sizes, and the repository's Playwright suites were not rerun.
