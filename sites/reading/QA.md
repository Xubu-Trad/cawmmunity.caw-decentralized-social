# Reading release 3 · review record

15 December 2026 · Candidate manifest SHA-256 `c1193ad07af7e6a9c72ebf1ac54c028c5d3e11766ca963a630cbb00ab507cb9b` · **Unpublished**.

One builder produced clean Linux outputs and compared them with the separately built Windows workers. This revision supersedes guide v15–17 and community v12–14. The current public versions at the time of comparison were guide v14 and community v11. See the [release order](../reader-review/STAGGERED.md). Browser widths describe CSS pixels. A test in a narrow desktop browser is useful evidence for layout. It does not establish behavior on a physical phone.

| Reading check | Result | Coverage |
| --- | --- | --- |
| Rebuild and compare | PASS_WITHIN_SCOPE | Rebuilt 200 entries including all original media, both host workers, the ZIP and the Ledger CAR. The paired site inventory hashes to `8fecdd766b77003a451495860dcc3b762fa147a9bc464d74fdf0883c719cfa86`. |
| Catalog checks | PASS_WITHIN_SCOPE | Six local tests. Verify legacy pairs, missing and duplicate keys, substitution names, digits, the status correction, exact arithmetic and held review. |
| Language coverage | INCOMPLETE | 925/925 IDs in English, Japanese, Spanish and Persian. The last three carry visible draft labels. 25 further languages have 925 missing IDs each. Native Japanese comments address an earlier version. No approval inferred for the new wording. |
| Screens | PASS_WITHIN_SCOPE | 4 routes × 4 widths × 3 engines, each checked in all four languages. The checks include visible control names, minimum button size, truncation, scrolling, dialog focus, native search and return to the same fragment. |
| Interaction | PASS_WITHIN_SCOPE | At 390 and 1440 each engine exercised the calculator, offline proof reader, hosted-style Journal fixture and themes. Four checks timed out on the first run. Chromium timed out capturing the desktop calculator after five seconds. WebKit timed out waiting for Journal content in both theme sweeps after 5.5 seconds and clicking the desktop fee-table summary after five seconds. The full eight-case runs of both browsers then passed without changing the build, assertions or time limits. The cause is unresolved. The earlier Firefox calculator and WebKit theme timeouts belong to releases 1 and 2. Include slower devices in the Apple review. |
| Screen landmarks | PASS_WITHIN_SCOPE | The earlier markup produced 56 repeat flags in three groups. The revised controls have a region name, Journal links are distinct from its navigation and supplementary notes sit within the right region. The paired and first-site versions each reported zero axe violations in 80 Chromium states. Inconclusive checks and actual assistive technology need human review. See the [separate check over the artwork](../reader-review/ART.md). |
| Offline comments | PASS_WITHIN_SCOPE | Six narrow and wide sessions across three engines used all four languages and exported local suggestions. No notes are transmitted. See the [review tools](../reader-review/README.md). |
| Stored packages | PASS_WITHIN_SCOPE | Guide v19 and community v16 are optional first-site builds. Guide v18 and community v15 are the final pair. All four workers and sorted archive representations were checked after saving without publication. A wrong hash and the earlier worker were both refused for each site. The compressed input and stored tar have different digests. |
| Assets and access | PASS_WITHIN_SCOPE | All ten presets, public home, guide and board artwork, topic routes, reading modes, foreground help, mixed-script text, identifiers and document direction. |
| Fee controls | PASS_WITHIN_SCOPE | 16 choices per language, direct and stake split, alternate interpretation, one smallest unit and over-precision. The calculator provides examples only. |
| Local proof | PASS_WITHIN_SCOPE | Deterministic test account. Wrong chain, balance, header, malformed file, oversize file, wrong anchor, wrong account, expired evidence and missing signed head all clear the result. No wallet discovery or RPC required. |
| Journal | PASS_WITHIN_SCOPE | Two synthetic identities, profile, image, alternative text, post, reply, original text, draft, simulated local translator, export and deletion. An actual installed translator and its output quality need separate testing. |
| Host shape and recovery | PASS_WITHIN_SCOPE | Response policies, apex routing, no local identity shortcut shipped, original Journal API, binding and SQL. Restored synthetic SQLite state before writes, compared media, reverted worker and retained a new post. |
| Archive | PASS_WITHIN_SCOPE | All four offline files recovered via the reader and Kubo offline. Four negative archive checks. No upload or independent availability claim. |
| Owner backup and hosted staging | BLOCKED | Host binding observed. The [offline comparison](../reader-review/RESTORE.md) passed eight local synthetic tests including missing and altered rows, references, media, sequence state and a same-file refusal. A recoverable owner backup, isolated host-side restoration and gateway evidence remain necessary. No production rows used for testing. |
| Native and bilingual approval | INCOMPLETE | Native-reader review of rendered corrections and independent financial, privacy and security review are outstanding. |
| Apple hardware | NOT_RUN | Safari on iOS and macOS, VoiceOver and real input methods require Apple-device results. No inference from WebKit GTK. |
| Publication and post-release verification | BLOCKED | Exact owner consent and applicable reviews required separately for each site. |

## Repeat the browser checks

See the [offline review instructions](../reader-review/README.md) for the reader form, saved archive and accessibility scans. After [rebuilding](README.md#reproduce-the-reading-sites), keep `work` pointing to the temporary parent directory. Use Python Playwright 1.58.0 and installed Chromium 145.0.7632.6, Firefox 146.0.1 and WebKit GTK 26.0 with fonts supporting all four scripts. Keep outputs from failures and reruns in separate directories. The fixture has no path to a production database.

~~~sh
g=sites/reading
for engine in chromium firefox webkit; do
  python3 -B "$g/screens.py" "$work/first/preview" "$work/screens-$engine" "$engine"
  python3 -B "$g/flow.py" "$work/first/preview" "$work/actions-$engine" "$engine"
done
~~~

An optional, separate local Anvil check uses `four.json` rebuilt and checked as in [the pilot](../../release/sepolia/pilot/RUN.md). This test is independent of a website release. It instruments only a temporary rehearsal copy, checks pending intent and permitted amounts across switches, then tests a lost response and recovery. No public wallet, user secret, usable production login or connected chain belongs in the fixture.

~~~sh
python3 -B "$g/trial.py" chromium "$work/four.json" --shots "$work/trial-chromium"
~~~

In the earlier funded rehearsal the first Chromium test expected the block number in a different warning element. It stopped before completing the flow. We corrected the test to check the isolated identifier in `review.adjust` and repeated both widths. With that correction, all six flows in Chromium, Firefox and Linux WebKit passed at 390 and 1440 for the prior release. Release 3 leaves the Ledger archive and catalogs unchanged. Keep the funded test evidence tied to the actual earlier run. The independent-reproduction requirement remains open.

## Review on Apple devices

1. Record the source revision, inventory hash, OS, browser, input method, text size, orientation and whether VoiceOver is enabled. Use an authorized preview or run the local preview on that machine. Do not expose test identities or a rehearsal service.
2. Before login, select the globe. Check the announced name, title, draft label, search field, back action and return focus. Search فارسی and فارسي, Español and espanol, 日本語 and English. A planned name must never be offered as an installed language.
3. At normal and enlarged text, rotate or resize. Check the header, rectangular panels, open guide, all fee rows, transfer questions and Journal privacy notice. Confirm every board, including Whispers, is described as public. Try reduced motion, neutral mode and the illustrated layout.
4. Try a Japanese composition and a mixed Persian, Latin and numeric draft. Cancel without posting. Copy an example address and hash. Compare exact strings and pronunciation. Switch language at Q10 and in the fee calculation. Check identical recipients, distribution and totals. Check a decimal comma, Persian decimal mark and one excess fraction digit.
5. Read the local Ledger. Change the selected account and check stale values disappear. No signing prompt should appear. Report each observed failure with a minimal reproduction. Leave out private text, account identifiers and personal material.

## Check the actual domains

Follow the [staggered instructions](../reader-review/STAGGERED.md) for the initial one-site deployment and to distinguish the exact language scripts. The commands below for candidates with both sites upgraded use the final paired reader. `public.py` makes only signed-out reads. Without `--candidate` it checks the previous worker pages (community 11, guide 14) and the two www redirects. It records both the full response hash and the exact application page hash. A single observed variable host script immediately before the closing body is recorded separately by size and hash. The script needs separate provider review. Matching the application bytes makes no claim that this script was expected or trusted. Other page changes fail the comparison. This can pass while the new picker is absent. Use `--candidate` only after a site is authorized and released. It also requires the reviewed home, reading and Ledger assets, response policy and working language selection. Use new report filenames for every run.

~~~sh
python3 -B "$g/public.py" "$work/before.json"
python3 -B "$g/public.py" "$work/guide-after.json" --sites codes --candidate "$work/first/preview"
python3 -B "$g/public.py" "$work/community-after.json" --sites tech --candidate "$work/first/preview"
~~~

Record the host deployment ID and source separately. Run the same steps manually in signed-out Safari on the actual released domains. A public URL, hosting draft, local simulator or response code cannot replace that check.
