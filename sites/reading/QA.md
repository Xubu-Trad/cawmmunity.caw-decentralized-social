# Reading release 6 · review record

15 December 2026 in New York · **Unpublished** · Manifest SHA-256 `fa43524d6063bf887d21250e80506c2e882172198945e228c3b57013690c546a`

[Compare public and proposed screens](../reader-review/compare/README.md) · [See the proposed screens](../reader-review/gallery/README.md) · [Compare with the previous record](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/0a5f299bef2447eab04d7d8f119fc832c0a02987/sites/reading/QA.md) · [Release order](../reader-review/STAGGERED.md)

No new saved hosting version. Guide 14 and community 11 remain the reference public versions. The old unpublished packages are superseded. A local browser run cannot establish what the live origin serves.

| Check | Status | Evidence |
|---|---|---|
| Packages | PASS_WITHIN_SCOPE | 200 assets in two reading sites, 183 artwork references and 67 original file hashes. Paired inventory `f07ebb6d1ae07387f96969d0b1b3648eae871c6efc75bbb3fd22e8d4e35ddb6f`. All four worker pins are separate. A second clean build reproduced the preview directory, archives and compatibility manifest. The four compiled workers matched again with Node 24.22.3 on Windows. Offline Kubo 0.43.2 restored four files byte for byte. No outside pin or custody is implied. |
| Locked actions | PASS_WITHIN_SCOPE | 25 unit checks in the two directories. The packaged workers refused GET and POST on the 15 action names plus four service names, under both path forms. The shell remained identical with transaction flags in its query. The hosted discussion and media path still runs in the synthetic rehearsal. This is evidence for these workers only. |
| Languages | INCOMPLETE | 960 source IDs in English with Japanese, Spanish and Persian drafts. The other 25 names are contribution opportunities. The offline reader prioritizes 66 passages and ran in three engines at 320 and 1240. New translations still need fluent and independent bilingual financial and privacy review. |
| Accessibility | PASS_WITHIN_SCOPE | Chromium and axe-core 4.11.0 found zero reported violations in 104 states per variant at widths 390 and 1440. This includes opening the new panels with Enter, inspecting the locked rows and closing with Space. Per variant, 72 views requested manual confirmation of the language button’s dialog ID and 88 requested contrast review. The local test verified the single dialog target. Keep the manual checks and [measurements over the illustrations](../reader-review/ART.md) separate. |
| Keyboard | PASS_WITHIN_SCOPE | A delayed close event in [release 5](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/0a5f299bef2447eab04d7d8f119fc832c0a02987/sites/reading) moved focus back to the language control after the reader moved on. Chromium reproduced 32 misses out of 32 rapid transfers. Returning focus once left zero misses in 32 cases on each of Chromium, Firefox and WebKit GTK. |
| Input and reading order | PASS_WITHIN_SCOPE | In 48 Chromium cases at 320×820, 820×390 and 640×820 with 200% root type on the last size, the picker responded to simulated taps, kept composing key events in its search field and restored focus. We checked the accessible names in the browser, the eight Ledger labels and horizontal bounds of open panels. Physical input methods, browser zoom and spoken output remain untested. |
| Local recovery | PASS_WITHIN_SCOPE | Five rollout combinations across four phases each. Dummy identities, a local database and media survived code reversal. Stored identity comparisons rejected 12 mismatches. No hosted backup, provider attestation or real account session is implied. |
| Public text | PASS_WITHIN_SCOPE | Four phone-friendly review pages reproduce all 66 priority strings in the offline form for each language. The check rejected changed source text, a direction change, a duplicate ID, a broken jump link and a different candidate hash. This compares text only. Native-reader review remains open. |
| Device form | PASS_WITHIN_SCOPE | The separate, unpublished form originally reused `version` for the browser field and a result. Its first test stopped on the ambiguous selector. After separating them, the form loaded all four variants in three engines at 320, 390 and 1440. A blank export and a synthetic incomplete observation stayed separate from the browser version and from other devices or settings. These checks do not record any real device result. |
| Cross-browser review | PASS_WITHIN_SCOPE | The four pages at six widths in three engines completed 72 screen runs. Of 24 initial interaction cases, 23 passed. WebKit GTK at 390 exceeded 5.5 seconds waiting for a board in the theme check. The same case passed separately with the original limit. An instrumented repeat checked 29 topic links and the return home. The longest of those 30 navigation calls was 685 ms on the repeat. Neither repeat establishes why the first attempt timed out. |
| Links | PASS_WITHIN_SCOPE | All 216 intended cross-site routes arrived in Chromium, Firefox and WebKit GTK across the three compatible pairings. Pairing the final reader with the legacy site reproduced exactly 18 broken Persian links. All 72 separate fee links from the guide’s availability panel reached the calculator. |
| Delivery | PASS_WITHIN_SCOPE | Verified 28 local response bodies and policies across four builds. Rejected 32 deliberately different responses. The isolated capture rehearsal checked 24 combinations of site, variant, engine and viewport with 108 views in total. The first Firefox attempt stopped before launch because the runner expected a default installation. With the same optional browser path setting as the other checks, all three engines passed. |
| Artwork | PASS_WITHIN_SCOPE | Each variant covered all ten themes across 160 first views. None of 3,870 measured text runs per variant was flagged. The lowest sampled ratio was 5.91 to 1. Some text still needs manual inspection. |
| Signed-out baseline | PASS_WITHIN_SCOPE | On December 15, the older releases returned 200 over HTTPS at 390 and 1440 with all three browser engines. All 12 visits lacked the new selector and script. Both www redirects returned 308 with the theme in the destination. The two old application pages matched after separating one variable provider addition. The earlier HTML has a policy in a meta element. There was no CSP header in those responses. The newer local pages have both. Check the additions, policy and caching at the origin again after each authorized update. |
| Publication | BLOCKED | Native language review, physical iPhone and Mac Safari, VoiceOver, hosting and exact saved-version review, rollback and explicit per-site authorization remain outstanding. The community release also requires isolated restoration of a real backup and provider identity checks. |

## Earlier findings retained

- The earlier [release 3 and 4 records](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/e699d24c780e8897a8cdda2130b0d60ed0b2c74b/sites/reading/QA.md) and [original route review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/e699d24c780e8897a8cdda2130b0d60ed0b2c74b/sites/reader-review/STAGGERED.md) still apply to those builds. The earlier record includes four initial interaction timeouts and their retries. Other runs include an initial Firefox desktop theme timeout and a WebKit process closing. None is dropped from its original revision.
- On release 5 a Spanish desktop fee-link interaction timed out and passed when repeated. That prompted the separate quick-focus test above. On the same release the Japanese guide-to-Boards link at 1440 exceeded the remaining 2,633 ms in WebKit GTK. The other 215 intended routes passed on the first run. An unchanged repeat of all three Japanese desktop links in that engine passed. We cannot infer a cause from elapsed time.
- An earlier local Ledger test confused the new account heading with proof data. Its reader now selects the proof fields. This was a check of the offline reading companion, not an authenticated CAW account.

## Repeat the browser checks

See the [offline review instructions](../reader-review/README.md) for the reader form, saved archive and accessibility scans. After [rebuilding](README.md#reproduce-the-reading-sites), keep `work` pointing to the temporary parent directory. Use Python Playwright 1.58.0 and installed Chromium 145.0.7632.6, Firefox 146.0.1 and WebKit GTK 26.0 with fonts supporting all four scripts. Keep outputs from failures and reruns in separate directories. The fixture has no path to a production database. The topic check repeats the theme run under the original time limits and also requires a successful local discussion response on each topic, recording the requested topic and timing even on failure.

~~~sh
g=sites/reading
for engine in chromium firefox webkit; do
  python3 -B sites/reader-review/next_focus.py "$work/paired/preview" "$work/focus-$engine.json" "$engine"
  python3 -B "$g/screens.py" "$work/paired/preview" "$work/screens-$engine" "$engine" --widths 320 375 390 820 1280 1440
  python3 -B "$g/flow.py" "$work/paired/preview" "$work/actions-$engine" "$engine"
done
python3 -B sites/reader-review/panel_reading.py "$work/paired/preview" "$work/touch.json"
python3 -B sites/reader-review/topic_check.py "$work/paired/preview" "$work/boards.json" webkit
~~~

An optional, separate local Anvil check uses `four.json` rebuilt and checked as in [the pilot](../../release/sepolia/pilot/RUN.md). This test is independent of a website release. It instruments only a temporary rehearsal copy, checks pending intent and permitted amounts across switches, then tests a lost response and recovery. No public wallet, user secret, usable production login or connected chain belongs in the fixture.

~~~sh
python3 -B "$g/trial.py" chromium "$work/four.json" --shots "$work/trial-chromium"
~~~

In the earlier funded rehearsal the first Chromium test expected the block number in a different warning element. It stopped before completing the flow. We corrected the test to check the isolated identifier in `review.adjust` and repeated both widths. With that correction, all six flows in Chromium, Firefox and Linux WebKit passed at 390 and 1440 for the prior release. Release 4 changes the read-only Ledger archive and Japanese rejection prompt. The funded flow is a separate build. Keep the funded test evidence tied to the actual earlier run. The independent-reproduction requirement remains open.

## Review on Apple devices

Save results in the [local device form](../reader-review/README.md#device-observations). It records the selected preview and distinguishes test conditions. Site publication needs a separate decision.

1. Record the source revision, inventory hash, OS, browser, input method, text size, orientation and whether VoiceOver is enabled. Use an authorized preview or run the local preview on that machine. Do not expose test identities or a rehearsal service.
2. Before login, select the globe. Check the announced name, title, draft label, search field, back action and return focus. Search فارسی and فارسي, Español and espanol, 日本語 and English. A planned name must never be offered as an installed language.
3. At normal and enlarged text, rotate or resize. Check the header, rectangular panels, open guide, all fee rows, transfer questions and Journal privacy notice. Confirm every board, including Whispers, is described as public. Try reduced motion, neutral mode and the illustrated layout.
4. Try a Japanese composition and a mixed Persian, Latin and numeric draft. Cancel without posting. Copy an example address and hash. Compare exact strings and pronunciation. Switch language at Q10 and in the fee calculation. Check identical recipients, distribution and totals. Check a decimal comma, Persian decimal mark and one excess fraction digit.
5. Read the local Ledger. Change the selected account and check stale values disappear. After a device is put to sleep and the two-hour limit passes, confirm the displayed amount clears when the page becomes active again. No signing prompt should appear. Report each observed failure with a minimal reproduction. Leave out private text, account identifiers and personal material.

## Check the actual domains

Follow the [staggered instructions](../reader-review/STAGGERED.md) for the initial one-site deployment and to distinguish the exact language scripts. The commands below for candidates with both sites upgraded use the final paired reader. `public.py` makes only signed-out reads. Without `--candidate` it checks the previous worker pages (community 11, guide 14) and the two www redirects. It records both the full response hash and the exact application page hash. A single observed variable host script immediately before the closing body is recorded separately by size and hash. The script needs separate provider review. Matching the application bytes makes no claim that this script was expected or trusted. Other page changes fail the comparison. This can pass while the new picker is absent. Use `--candidate` only after a site is authorized and released. It also requires the reviewed home, i18n.js, reading and Ledger assets, response policy and working language selection. Use new report filenames for every run.

~~~sh
python3 -B "$g/public.py" "$work/before.json" --captures "$work/before-images"
python3 -B "$g/public.py" "$work/guide-after.json" --sites codes --candidate "$work/paired/preview"
python3 -B "$g/public.py" "$work/community-after.json" --sites tech --candidate "$work/paired/preview"
~~~

Use `--captures` with a new local directory on either verification command to retain signed-out visual evidence. The previous version supplies a first viewport only. On an authorized new version, the check also captures the picker, availability and Ledger explanations and the illustrative community calculator. It blocks the discussion API for these captures. Review the files privately before sharing. The browser contexts block service workers, so they cannot diagnose an older open tab or a pre-existing cache. Reopen the page after saving drafts if the previous layout remains. Never clear all browser data to run this check.

Record the host deployment ID and source separately. Run the same steps manually in signed-out Safari on the actual released domains. Sign-out observations record blocked requests, worker counts, the current controller flag and counts of cookie attributes. The check retains no cookie names or values. A fresh session with service workers blocked cannot establish the state of an existing installation, authentication cookies or provider retention. Check those separately. A public URL, hosting draft, local simulator or response code cannot replace the device check.
