# Journal usability demo (optional)

A tester's notes from using the public Journal, turned into thirty-four small, separate changes. Each one is its own file in `items/` and its own commit, so you can take any of them, change them, or ignore them all.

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
| `draft-through-sign-in` | A signed-out draft was lost on sign-in, so the panel asked people to copy it first | The text is kept in this tab only (sessionStorage), comes back after a cancelled sign-in, goes into the post box after sign-in and is then removed; never posted by itself. Copy draft and its notice are gone |
| `preview-photos` | The preview left out attached images, and a reply preview said "Public post" | Copies of the attached images under the preview text; a reply says "Reply" |
| `heading-hash` | Any multi-line post's first line (up to 82 characters) became a heading | Only a first line starting with `# ` is a heading, shown without the `# `; `#CAW` stays a hashtag. Posts without `# ` lose their automatic heading |
| `account-seal` | Nothing in the header showed you were signed in; Sign out was only in the Journal action bar | While signed in, your picture or initial fills the CAW seal button (the crystal is hidden), and its menu starts with @name, My profile and Sign out (with a note when an unsent draft would be lost). Seal size and menu behaviour are unchanged |
| `one-post-button` | Signed out, the list had both "Draft a post" and "Sign in to post +" | One "Post" button where the signed-in button is; it opens the draft panel with "Sign in to post" below. Signed-out Like / reCAW open that notice |
| `seal-sign-in` | Signed out, the seal menu had no way to sign in | A green "Sign in" button at the top of the seal menu; it moves to the Journal and opens the same notice about what ChatGPT may share, from any page |
| `portrait-picker` | The picture row showed the browser's "Choose File / No file chosen", and "Remove picture" even with no picture | "Choose image" and "Remove picture" side by side; Remove only when there is a picture; a chosen picture shows at once with a dashed ring and "Save your profile to publish this picture." |
| `profile-look` | People looked in the profile editor for a way to change the big banner, which is a per-browser theme | A separate box below the editor, "How the site looks for you" (only you see this), with the current theme and buttons that open the existing Theme dialog or its Create a theme part. Separate from Save profile |
| `seal-glow` | Nothing marked the moment of signing in, or a new picture | Right after signing in, and after saving a new or removed picture, the seal pulses twice (1.4 s) as it shows your picture. Not on reloads, page changes, redraws, choosing a file or a failed save; none with reduced motion or paused banner motion; nothing moves |
| `own-card-close` | Your own profile card sat above your posts every time | A close button (like the composer's) on your own card only. It stays closed in this tab until the next sign-in, or until My profile is chosen in the seal menu |
| `logo-spin` | (A matter of taste.) | The logo mark turns once, about 1 s, every 10 s. Words do not move. Not with reduced motion, paused banner motion, or in a background tab. Easy to leave out on its own |
| `no-profile-tab` | My profile was both a Journal tab and a seal menu entry | The tab is dropped; the seal menu keeps it. On profile pages no tab looks selected, the page heading says where you are, and `#journal/profile` still opens |
| `profile-order` | The look box sat below rarely used data links, and Sign out was repeated on the page | My profile reads: editor, then the look box, then privacy / download / delete last. Sign out is left to the seal menu once a profile exists |
| `no-session-row` | Signed in, a thin "@name … Sign out" row sat above every list, repeating the seal menu | The row is dropped; your name, My profile and Sign out stay in the seal menu on every page and at phone width |
| `guest-to-notice` | `guest-actions` sent Like / reCAW straight to sign-in, skipping the notice about what ChatGPT may share | They open that notice and move to it; if it is missing, they still go to sign-in |

New strings exist in English and Japanese only; other languages show the English text for them (without that fallback the Journal did not load in those languages).

Translation was checked for real by the tester in Chrome on Windows (an English post, Download, then translated). Edge was not checked.

## Try it

From a clean checkout of this branch, build the pair as in [the lanterns reproduction](../lanterns/README.md), then:

```bash
node sites/common-room/demo-usability/apply.mjs "$w/pair"                # all items
node sites/common-room/demo-usability/apply.mjs "$w/pair" reply-label    # just one
node sites/clear-light/preview.mjs "$w/pair" 34803 tech
```

Open `http://127.0.0.1:34803/`. Sign in with a fictional profile from the local chooser. Only the fictional local preview was used, with no hosted site, account or database.

Checked by hand in a Chromium-based browser on Windows, mostly in Japanese (some English and Spanish), at desktop width and at an emulated 390 px phone width. No other browsers or real phones, and the repository's Playwright suites were not rerun.

Screenshots from that local preview are in `screens/` (fictional profiles and test pictures only).
