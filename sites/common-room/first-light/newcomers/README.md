# First visit · Reading 17.4.20

**Priority 1 · Independent recovery is on hold and has not been independently witnessed.**
No one needs to identify themselves, enrol, send files or schedule an outage to try these guides. The two archive holders, independent reference, private read path and separate witness are still unconfirmed. This change only concerns the hosted alpha.

## Start with a browser

- [First visit](https://cawmmunity.tech/#first-steps) takes you to the public Journal, Boards or practice wallet. Reading needs no sign-in. Anything posted, including in Whispers, is public.
- [New developer](https://cawmmunity.codes/#first-steps) introduces the local demo, one fictional account and a file comparison. The English [quickstart](https://cawmmunity.codes/technical.html#quickstart) uses a pinned demo. The [one-name example](https://cawmmunity.codes/technical.html#one-name) uses a different folder and revision. A successful exit and the last line both matter. A matching file cannot establish custody, freshness or a trusted checkpoint.
- If a step fails, stop there. A public comment needs at most the step, expected result and observed behavior. Do not include names, personal details, private links, records or logs. Reporting is optional. No real wallet, signing, public deployment or payments are enabled.

## Check a published version without hosting access

Use Node.js 24.20.0 and an installed Playwright with Chromium. From this folder, replace GUIDE_REVISION with the 40-character revision of the guide used for that publication. The 10-character prefix on the page must agree. This revision is separate from both exercise revisions.

```sh
node browser.mjs GUIDE_REVISION ./checks public chromium codes
node browser.mjs GUIDE_REVISION ./checks public chromium tech
```

The checks use fresh signed-out contexts and only allow read requests to the selected domain. They open the menu by keyboard or touch, switch languages and back, follow links and check the version, overflow and page errors. On .tech they also open and close the practice dialog, visit the board directory and open the Journal. No posts, sign-in or registration. Results and viewport screenshots stay in the output folder. Avoid sharing unreviewed screenshots of community posts. Emulated phone and tablet dimensions cannot establish physical Safari behavior.

## Rebuild on disposable copies

For maintainers who already have the matching source trees, use a pristine pair of Reading 17.4.19 directories named `cawmmunity.codes` and `cawmmunity.tech` inside BEFORE. Make a separate copy named AFTER. Do not copy credentials, database contents or user records. The baseline is .codes v63 and .tech v59. `reading-19.json` pins the input pages, scripts and builders. The Journal API is only present on .tech.

Run with BEFORE and AFTER replaced by their paths. Use a fresh AFTER for every run. The transformation refuses an unexpected source, a swapped site or an already patched tree.

```sh
node build.mjs AFTER/cawmmunity.codes codes GUIDE_REVISION
node build.mjs AFTER/cawmmunity.tech tech GUIDE_REVISION
(cd AFTER/cawmmunity.codes && node build-worker.mjs cawmmunity.codes)
(cd AFTER/cawmmunity.tech && node build-worker.mjs cawmmunity.tech)
node check.mjs BEFORE AFTER GUIDE_REVISION
```

The check compares every public file with its intended content, checks that the API and builders are unchanged, exercises direct links and enforces the file size budget on both bundles. No deployment is performed. The existing site language selector supplies language and direction. The new script uses fixed text only. Layout coverage of the 29 language choices does not constitute translation approval. The full developer walkthrough is marked EN.
