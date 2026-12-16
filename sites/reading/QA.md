# Reading release 5 · review record

15 December 2026 in New York · **Unpublished** · Manifest SHA-256 `8827ee49527fbafab240f84a045ba56c927c11bb6538d4d321fda209cefae99a`

[See the proposed screens](../reader-review/gallery/README.md) · [Compare with the previous record](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/e699d24c780e8897a8cdda2130b0d60ed0b2c74b/sites/reading/QA.md) · [Release order](../reader-review/STAGGERED.md)

No new saved hosting version. Guide 14 and community 11 remain the reference public versions. The old unpublished packages are superseded. A local browser run cannot establish what the live origin serves.

| Check | Status | Evidence |
|---|---|---|
| Packages | PASS_WITHIN_SCOPE | 200 assets in two reading sites, 183 artwork references and 67 original file hashes. Paired inventory `84364d129748488d64c2d8002f3091d66f6ef42010c14ef7feb1087fb2ceffef`. All four worker pins are separate. The old package and homepage digests correctly stopped the rehearsal until reconciled. |
| Locked actions | PASS_WITHIN_SCOPE | 25 unit checks in the two directories. The packaged workers refused GET and POST on the 15 action names plus four service names, under both path forms. The shell remained identical with transaction flags in its query. The hosted discussion and media path still runs in the synthetic rehearsal. This is evidence for these workers only. |
| Languages | INCOMPLETE | 960 source IDs in English with Japanese, Spanish and Persian drafts. The other 25 names are contribution opportunities. The offline reader prioritizes 66 passages and ran in three engines at 320 and 1240. New translations still need fluent and independent bilingual financial and privacy review. |
| Accessibility | PASS_WITHIN_SCOPE | Chromium and axe-core 4.11.0 found zero reported violations in 104 states per variant at widths 390 and 1440. This includes opening the new panels with Enter, inspecting the locked rows and closing with Space. Automated results do not establish screen-reader usability. |
| Local recovery | PASS_WITHIN_SCOPE | Five rollout combinations across four phases each. Dummy identities, a local database and media survived code reversal. Stored identity comparisons rejected 12 mismatches. No hosted backup, provider attestation or real account session is implied. |
| Cross-browser review | INCOMPLETE | The initial Chromium calculator, Ledger, hosted discussion fixture and theme interactions passed at 390 and 1440. The broader width, artwork and cross-domain checks are tracked separately. Early preview testing caught a Ledger heading that interfered with the translated proof fields. The offline reader now excludes only the explanatory heading. |
| Publication | BLOCKED | Native language review, physical iPhone and Mac Safari, VoiceOver, hosting and exact saved-version review, rollback and explicit per-site authorization remain outstanding. The community release also requires isolated restoration of a real backup and provider identity checks. |

## Repeat the browser checks

See the [offline review instructions](../reader-review/README.md) for the reader form, saved archive and accessibility scans. After [rebuilding](README.md#reproduce-the-reading-sites), keep `work` pointing to the temporary parent directory. Use Python Playwright 1.58.0 and installed Chromium 145.0.7632.6, Firefox 146.0.1 and WebKit GTK 26.0 with fonts supporting all four scripts. Keep outputs from failures and reruns in separate directories. The fixture has no path to a production database.

~~~sh
g=sites/reading
for engine in chromium firefox webkit; do
  python3 -B "$g/screens.py" "$work/first/preview" "$work/screens-$engine" "$engine" --widths 320 375 390 820 1280 1440
  python3 -B "$g/flow.py" "$work/first/preview" "$work/actions-$engine" "$engine"
done
~~~

An optional, separate local Anvil check uses `four.json` rebuilt and checked as in [the pilot](../../release/sepolia/pilot/RUN.md). This test is independent of a website release. It instruments only a temporary rehearsal copy, checks pending intent and permitted amounts across switches, then tests a lost response and recovery. No public wallet, user secret, usable production login or connected chain belongs in the fixture.

~~~sh
python3 -B "$g/trial.py" chromium "$work/four.json" --shots "$work/trial-chromium"
~~~

In the earlier funded rehearsal the first Chromium test expected the block number in a different warning element. It stopped before completing the flow. We corrected the test to check the isolated identifier in `review.adjust` and repeated both widths. With that correction, all six flows in Chromium, Firefox and Linux WebKit passed at 390 and 1440 for the prior release. Release 4 changes the read-only Ledger archive and Japanese rejection prompt. The funded flow is a separate build. Keep the funded test evidence tied to the actual earlier run. The independent-reproduction requirement remains open.

## Review on Apple devices

1. Record the source revision, inventory hash, OS, browser, input method, text size, orientation and whether VoiceOver is enabled. Use an authorized preview or run the local preview on that machine. Do not expose test identities or a rehearsal service.
2. Before login, select the globe. Check the announced name, title, draft label, search field, back action and return focus. Search فارسی and فارسي, Español and espanol, 日本語 and English. A planned name must never be offered as an installed language.
3. At normal and enlarged text, rotate or resize. Check the header, rectangular panels, open guide, all fee rows, transfer questions and Journal privacy notice. Confirm every board, including Whispers, is described as public. Try reduced motion, neutral mode and the illustrated layout.
4. Try a Japanese composition and a mixed Persian, Latin and numeric draft. Cancel without posting. Copy an example address and hash. Compare exact strings and pronunciation. Switch language at Q10 and in the fee calculation. Check identical recipients, distribution and totals. Check a decimal comma, Persian decimal mark and one excess fraction digit.
5. Read the local Ledger. Change the selected account and check stale values disappear. After a device is put to sleep and the two-hour limit passes, confirm the displayed amount clears when the page becomes active again. No signing prompt should appear. Report each observed failure with a minimal reproduction. Leave out private text, account identifiers and personal material.

## Check the actual domains

Follow the [staggered instructions](../reader-review/STAGGERED.md) for the initial one-site deployment and to distinguish the exact language scripts. The commands below for candidates with both sites upgraded use the final paired reader. `public.py` makes only signed-out reads. Without `--candidate` it checks the previous worker pages (community 11, guide 14) and the two www redirects. It records both the full response hash and the exact application page hash. A single observed variable host script immediately before the closing body is recorded separately by size and hash. The script needs separate provider review. Matching the application bytes makes no claim that this script was expected or trusted. Other page changes fail the comparison. This can pass while the new picker is absent. Use `--candidate` only after a site is authorized and released. It also requires the reviewed home, reading and Ledger assets, response policy and working language selection. Use new report filenames for every run.

~~~sh
python3 -B "$g/public.py" "$work/before.json"
python3 -B "$g/public.py" "$work/guide-after.json" --sites codes --candidate "$work/first/preview"
python3 -B "$g/public.py" "$work/community-after.json" --sites tech --candidate "$work/first/preview"
~~~

Record the host deployment ID and source separately. Run the same steps manually in signed-out Safari on the actual released domains. A public URL, hosting draft, local simulator or response code cannot replace that check.
