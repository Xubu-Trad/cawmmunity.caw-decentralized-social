# Reading room for both community sites

[View the mobile and desktop reading preview](gallery/README.md) · [Compare the live sites and the proposal](compare/README.md) · [Rebuild the screenshots](gallery.py)

The [website changes](../reading/README.md) and the review tools live in separate directories. **Nothing here ships in either website.** The owner can publish one site without deploying a contract or waiting for the other site. Release remains on hold. Check [which version can go first](STAGGERED.md) and [read the contrast results](ART.md).

## Read the draft on a phone

[English](wording/en.md) · [日本語](wording/ja.md) · [فارسی](wording/fa.md) · [Español](wording/es.md)

These pages contain the same 66 priority passages as the offline form. Each translated line has a disclosure for its English original. The language pages show source strings. For rendered text, use the [screens](gallery/README.md) or the local preview. In particular `review.adjust` describes the separate local rehearsal. It cannot create a transaction in either website.

To reproduce these pages, first build COMMENTS.html as described below. Generate a new directory and compare it with the recorded pages. The comparison checks the language, text direction, original, label and candidate digest. Human language review is separate.

~~~sh
r=sites/reader-review
node "$r/lines.mjs" "$work/wording"
python3 -B "$r/check_lines.py" "$work/COMMENTS.html" "$work/wording"
diff -ru "$r/wording" "$work/wording"
~~~

## Compare a sentence

From the repository root with the reading dependencies installed, use Node 24.20.0 to run the following. Choose a new output filename.

~~~sh
node sites/reader-review/desk.mjs "$work/COMMENTS.html"
~~~

Open the file offline. The selector switches between 日本語, فارسی, Español and English. Start with 66 priority items about status, availability, account values, privacy, transfers and the 14 manifesto questions. Use All entries to search all 960 items in the selected language or English. The section list uses the public ID prefix.

1. Read the wording next to the source. Try the actual screen, error or fee case in the preview too. With Persian, check both reading order and the exact copy of any address. Keep placeholders such as `{amount}`.
2. Enter a reason or a question, optionally with a proposed correction. Save it to the list. To revise a saved comment choose its ID. Changing the language will not erase notes. This page keeps them only in memory.
3. Download before closing. The JSON lists only saved comments with the exact ID, original, draft, suggestion, reason and version fingerprints. Read it before sharing. Leave out real account records, contact details, recovery material and signing data. Copy voluntary feedback to the public review using [the contribution guide](../reading/TRANSLATING.md). The file has no publication authority. It sends nothing automatically.

This is an aid for fluent readers. The 66 prioritized messages are not a complete wording review. The compiled language files and script-free comparison under `languages/` remain available as before. Issues, disagreements, incomplete checks and operator limitations all belong in the review.

## Contribute a few lines in another language

The [language register](../reading/languages.json) includes 25 languages with no translations yet. Use the offline workshop for those languages. To suggest a correction in an installed language use the reader above. Both tools use the same 960 English strings. Neither file is installed in the websites.

~~~sh
a=sites/reader-review
node --test "$a/contribute.test.mjs"
node "$a/contribute.mjs" page "$work/CONTRIBUTE.html"
python3 -B "$a/check_contribute.py" "$work/CONTRIBUTE.html" "$work/contributions.json"
~~~

Open **CONTRIBUTE.html** locally. Choose the language by its native name. Search for a phrase or text ID. Start with a single passage, then use **Add line**. The script checks fields in braces, number groups, Sepolia, both domains and long hexadecimal identifiers. Select **Unfinished edits** before downloading. Changing language or searching preserves work in this tab. Download each language separately before closing. Open the downloaded JSON here to resume. A differently worded duplicate stops the import and leaves existing lines alone.

Keep private material out of the file. Check the English source, punctuation, subject, amounts, recipient and conditions with another reader. Digit groups alone cannot establish whether an amount is correctly expressed. Leave a disputed line out and record the issue separately. A contribution needs no account or network connection. A recipient can inspect a file without installing the suggestions.

~~~sh
node sites/reader-review/contribute.mjs inspect "$work/draft.json"
~~~

Expect status 2 for an incomplete draft with a list of missing IDs. A rejected file returns 1. A complete file that passes the structural checks returns 0. Unchanged lines are listed for human inspection. **Every case remains on hold.** Feedback about the source, local usage, privacy or the fee calculation can be shared separately. See [review stages](../reading/TRANSLATING.md) before preparing a complete catalog.

The earlier Persian example in the manual test sheet was three fractional places short. Check both printed amounts with the parser before an Apple test. No claim of a completed Apple test follows from a correct amount.

The browser exercise downloads and reopens a synthetic line, checks five writing systems or locale variants, restores in-progress edits after changing language and rejects five mismatched or invalid inputs. It compares the file hash at 390 and 1440 CSS pixels in Chromium, Firefox and Linux WebKit. This tests the tool. No browser or human translation claim follows for the empty catalogs.

## Accessibility tests

After [building in a clean directory](../reading/README.md#reproduce-the-reading-sites) and installing the browser test dependencies, the following commands exercise the offline form and the actual reading pages. Keep outputs from each run. The external library is for local testing only. The site does not load it.

~~~sh
set -e
a=sites/reader-review
python3 -B "$a/check_desk.py" "$work/COMMENTS.html" "$work/form-tests"
npm install --prefix "$work/axe" --ignore-scripts --no-audit --no-fund --save-exact axe-core@4.11.0
lib="$work/axe/node_modules/axe-core/axe.min.js"
echo "e9e5863c33a874f09bc01acd9234b7e3c871479f5eef8802fa582544465e6d01  $lib" | sha256sum --check
python3 -B "$a/check_access.py" "$work/paired/preview" "$lib" "$work/landmarks.json"
~~~

The rules run on 13 page, disclosure or dialog states in four languages and at two widths. The program verifies the complete asset list before use. It checks that each language trigger references one actual dialog, including when it is closed. Results include both violations and inconclusive rules. A zero count of flagged violations is a partial automated result. It cannot certify accessibility, image contrast, screen-reader navigation, translation accuracy, human consent, published availability or Safari compatibility.

## Device observations

Use the interactive form or the manual sheet below. The form is a local aid. No site is updated and there is no upload. It generates separate results for each variant, device, language and setting. A blank record starts with **NOT_RUN**. When an observation is attempted, save the steps, OS and browser versions, viewport, date and device type. Choose the correct device before entering details. Do not include names, account details, device identifiers, addresses or private URLs.

From the [two local builds](STAGGERED.md#reproduce-without-a-host-or-real-accounts), compare the source revision with an independently obtained commit. Use a clean checkout of that source.

~~~sh
rev=$(git rev-parse HEAD)
node sites/reader-review/device.mjs "$work/first/separate.json" "$rev" "$work/DEVICE.html"
python3 -B sites/reader-review/check_device.py "$work/DEVICE.html" "$work/device-form.json"
~~~

Open **DEVICE.html** locally. Match the selected worker hash against the release record. Test on an actual iPhone or Mac with Safari and VoiceOver. A separate option is available for Chrome on Android with TalkBack. Type with the native keyboard and try moving from the language chooser to the availability notice immediately. Verify that an unavailable amount is read aloud and that no financial action is offered. Use an isolated authorized staging copy on another device.

The generator checks the pinned manifests and records the Git revision you supply. It cannot prove the source of a running copy. The automated test exercises the form, checks that observations remain separated across devices and discards a blank test download. Neither automation nor the form authenticates a reviewer or changes publication status. Review the saved JSON before sharing.

## Apple device review sheet

Complete one line per device, language and website. Keep the before and after reports separate. For a Mac, the local reading preview runs without a login or shared database. For a phone, use an authorized isolated staging URL with the matching recorded bytes. Keep the synthetic test server private. Avoid public previews that accept test identity headers.

| Observation | What to record |
| --- | --- |
| Build | Candidate SHA-256, website, hosted version if applicable, date, preview or public |
| Environment | iOS or macOS version, Safari, VoiceOver, viewport, orientation, text scale and language |
| Reading | Start signed out. Listen to the page title, shortcuts, reading choice, guide heading and navigation names in the rotor. Compare Journal tabs with the related links. |
| Picker | Search the native name and an accented alias. Type with the native keyboard. Choose the result, cancel a second time, confirm focus and page position. Include a planned language. |
| Dialog | Open the guide. Confirm usable next and close buttons, no background interaction while open and focus on the trigger after closing. |
| Text | Zoom to 200%, rotate and use the neutral reading mode. Inspect text over the moon, dark areas and controls. Try reduced motion. Copy the example hash and compare it left to right. |
| Amounts | Turn on all four example fees. At a starting amount of 41,000 test tokens with one smallest unit added, confirm that one unit remains. Try `41000,000000000000000001` in Spanish and `۴۱۰۰۰٫۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۰۱` in Persian. Switching languages must preserve the amount. Check an extra fraction digit is rejected. |
| Public Journal | Check every board is described as public, including Whispers. Use synthetic staging text only. Verify Show Original when a local translator is available. |
| Outcome | PASS_WITHIN_SCOPE, FAIL, INCOMPLETE or NOT_RUN. Include actual reproduction steps and any lost focus, clipping, unreadable labels or mixed-direction text. |

A mobile viewport in a Linux browser is separate evidence from a physical phone. Before releasing either site, see the [per-domain publication checklist](../reading/README.md#release-one-site-at-a-time).

## Estimate the saved identity without a hosting account

A custodian with **previously saved** packages for the two domains can reproduce the expected stored hashes before any new upload. Use the paired and first directories from [the local build](STAGGERED.md). Supply the older guide first. Run from the repository root.

~~~sh
python3 -B sites/reader-review/estimate.py "$work" "$prior_guide" "$prior_community"
~~~

Check `priorStoredEstimate` against the hosting service's separate saved record for that older version. A self-computed value alone cannot establish the old version. The estimates reuse only the checked project configuration and the original migration files. They use the new local workers. A changed project, previously saved worker or coordinated change to both copies of either migration must fail. Check that the real data is backed up, recoverable and attached to the intended host separately. Nothing here creates an upload, contacts the service or grants approval. Independent builders can use their own reviewed configurations in a separate build. These pins describe only this pair of hosting projects.

## Check a saved archive without publishing

Use a local release archive with the exact files reviewed for each hosting project. Compare the project, configuration, source revision and migration files against the owner’s known copy separately. This command compares a second level of evidence. It checks the worker digest against the release manifest and reconstructs the archive format observed on these projects. Keep the host-provided digest independent of the file being checked.

~~~sh
python3 -B sites/reader-review/check_archive.py "$path_to_package" cawmmunity.codes "$saved_content_hash"
~~~

Use `cawmmunity.tech` for the community package. Use `predict` for a local estimate before saving. Prediction alone is never a release check. The exact project configuration and both copies of each migration must match their prior digests, even if both SQL copies changed together. The stored representation reconstructed here includes only regular files in name order, with mode 0644, zero timestamps and zero user and group IDs. The uploaded gzip archive has different headers and a different SHA-256. Stop on any unexplained mismatch. Matching these bytes cannot prove which code is serving public requests, establish data recovery or grant consent.

## Journal release evidence

The [private restore checklist](RESTORE.md) covers the required host-side evidence and an optional offline comparison for two closed SQLite exports. It applies to the community site. Keep all private inputs outside the checkout.
