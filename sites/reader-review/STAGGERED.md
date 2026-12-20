# Releasing the guide and the community site at different times

## Which releases this covers

[PR #93](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/93) reviews the historical transition at [5c097ca8](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/5c097ca8fe1f0904e0e502756c5bf51c17d9b8b9). The original PR branch stops there. [The open-tab correction](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/dd48513e9eb94056460fbd09f43b0f1e07538a9d) and these extended tests belong to the later `review/vale-navigation` line. A review of the original commit alone does not cover the correction. Keep this directory for reproducing a return to the **legacy single-language reader**. The hold below describes that old package.

On 18 December the two public sites received [Reading 16.1](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/49e7332144fea980f93c2a1ed4c06ce95894c1fc/sites/clear-light), which accepts both link formats. Its previous hosted pair is [Reading 16](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/269598db3915c4a3ae12e79e2d8f4f32befe12cc/sites/clear-light) (guide 35 and Journal 32). Neither release calls for rolling a live receiver back to the single-language code. Existing drafts need protection before switching documents. Preserve the draft first, then reload each affected *sending* tab and follow a fresh link. The preferred policy is to retain receivers that understand both formats.

### December 20 follow-up to [ahdmesh’s R-02 findings](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/93#issuecomment-7805857468)

We repeated the two historical transitions with `?theme=dream`. The exercise used saved local responses. For each pair we tested three destinations, four languages (English, Japanese, Spanish and Persian), two widths (390 and 1440 pixels) and Chromium, WebKit and Firefox. Of the **144** routes, **0** exposed the intended heading from the stale tab. All **144** did from the reloaded sender with the compatible handler. The browser's layout test counted 48 of the stale destinations as visible. All 48 were outside the visible screen. The regression also rejects headings behind an overlay, with zero opacity, with transparent text or offscreen. These checks do not cover every CSS effect. [Counts and input digests](resident-theme.json).

Run the following for each transition directory after generating its pages as described below. Supply a distinct, unused output path per run. Leave off `--saved-theme` for the no-query control.

~~~sh
python3 -B "$a/resident_tabs.py" "$work/proof/pages" "$work/dream.json" \
  --saved-theme dream --languages en ja fa es --widths 390 1440 \
  --engines chromium webkit firefox
~~~

No hosted rollback, physical Safari check or authenticated draft recovery took place. Keep the independent Chromium results distinct from this local repeat.

## Historical package


**HOLD** · No authorization, migration, wallet action or public release. This directory adds an optional build and review tools to [the reading candidate](../reading/README.md). [Release 6](../reading/README.md) keeps the two link formats from [#93](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/93) and the contrast treatment from [#95](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/95). It retains the Ledger expiry correction, explains which actions are available before testnet and keeps keyboard focus on the next selection after a language change. Use this order for a staggered publication. The earlier instructions for checking one site by itself do not cover the links between versions.

People who choose فارسی and follow the guide's Journal link expect to land in the Journal. A paired site sends `#~fa/journal` so the new reader can choose Persian and then open `#journal`. A site still running the previous version does not understand that format. Journal and Boards remain hidden. The account proof section exists on the guide but the marked link fails to address it.

The first site now sends plain section links across domains. When it receives a marked link from the second site, it still understands the language. Each site remembers its own choice. A legacy site still displays English. Once both sites support language selection, use the paired versions to carry the language both ways. No query parameter, browser fingerprint or shared login is needed for that handoff.

## Choose a path

The new builds have no hosting numbers. The guide can go first once its own requirements are met. `A` means the first site with the compatibility change. `P` indicates the final paired reader. Guide drafts v15 through v19 and community drafts v12 through v16 are superseded. Never choose those drafts for this release. Match the exact source, worker and stored archive for each new site separately before requesting approval.

| Stage | Guide first · .codes / .tech | Journal first · .codes / .tech |
| --- | --- | --- |
| Existing | 14 / 11 | 14 / 11 |
| First eligible site | **Guide A** / 11 | 14 / **Community A** |
| Other site eligible | Guide A / **Community P** | **Guide P** / Community A |
| Language follows links both ways | **Guide P** / Community P | Guide P / **Community P** |

Select the saved build by project, source and archive hash. A paired version may have a lower saved number than the compatibility version. Never deploy whatever happens to be newest. If only one site has approval, stop after the approved step. Check the other site's current version before each change. If either version has changed, repeat the comparison with the actual pair.

Obtain the site-specific reviews and owner authorization before any change. The [device sheet](README.md) and [review requirements](../reading/QA.md) still apply. The guide has no database. The Journal also requires a private backup and restore on isolated hosting, preserved records, verified login and logout, export, deletion, identity boundary, direct-origin restrictions, provider retention and rollback. Never run these fixtures on hosted data. No operator configuration or private backup belongs in this repository.

For authorized rollback follow the chosen column in reverse. If keeping one site new, put it on its compatibility build **before** returning its partner to legacy. Retain the current database and all later writes. Stop and obtain operator assistance for a storage mismatch. Recheck both domains, deep links, HTTPS and www redirects at every step.

### Open tabs during a rollback

**Reproduced on 17 December 2026 UTC.** In [the original set](resident-first.json) and [release 6](resident-six.json), all 36 still-open senders missed the intended destination. Reloading the sender restored all 36 targets. The runs used the real links in Persian at 390 and 1440 CSS pixels in Chromium, Firefox and Linux WebKit. This only checks these two historical pairs against their specified legacy receivers. It does not measure a hosting rollback or physical Safari.

A successful deployment changes the next document fetched. It cannot replace the click handler in a tab someone has left open. [Finding 93-R01-F04](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/93#issuecomment-7797010247) demonstrates why checking only a new tab gives false reassurance. A paired sender can still send `#~fa/journal`, `#~fa/boards` or `#~fa/account-proof` to a legacy receiver. The account proof heading can be present but out of view.

1. Keep a compatible receiver available while old tabs can send marked links. Prefer the last known-good version that understands both formats. A time delay alone cannot drain an open or suspended tab.
2. If rollback to a truly legacy receiver is unavoidable, restore compatibility on the sender first. Explain that readers with an open tab should keep any draft they want, reload the **sending** page and follow the link again. Reloading just the legacy destination can leave the old fragment in place. Direct plain links are [Journal](https://cawmmunity.tech/#journal), [Boards](https://cawmmunity.tech/#boards) and [account proof](https://cawmmunity.codes/#account-proof).
3. Test an already-open sender and a refreshed sender, in both directions. Click the real control and check the visible destination. Count a stale tab as affected until it can be refreshed or the dual-format receiver is restored. Never roll back Journal records to repair navigation.

This procedure concerns a rollback to the old single-language software. Reading 13 understands language fragments. Its public hosting versions have separate numbers from the historical Worker fixtures below. Never choose a rollback by a version number alone.

Run this [regression](resident_tabs.py) against the historical #93 transition directory or the exact release 6 directory produced below. The first of two pre-existing documents must reproduce the stale route. Only the second reloads to get the compatible handler. A navigation error, wrong host, invisible destination after reload or missing capture is a test failure. No real traffic, accounts or deployment are involved.

~~~sh
python3 -B "$a/resident_tabs.py" "$work/proof/pages" "$work/resident.json"
~~~

## Identify the first release

The only differences from the paired release 6 inventory are the two copies of `i18n.js`. No catalog, fee rule, theme, illustration, ledger file, API or schema change.

| SHA-256 | Value |
| --- | --- |
| Paired `sites/reading/candidate.json` | `fa43524d6063bf887d21250e80506c2e882172198945e228c3b57013690c546a` |
| First `separate.json` | `e004df685ce1ee1257b08c946018e890fcbd13a77d43cae57de2d2fc8275964b` |
| First `preview/SHA256SUMS` | `ff57b3dea4881c423054892a5efb9d4963a93355cfa2359321d3dbc211362c13` |
| First guide Worker | `e9bc7ad3e9aad62045132073fa4dfa0992505de1dd09ddb0aebb8cd9aaa887a6` |
| First community Worker | `abdcba58e1033b10fe63a78317efce5531156d964edb08439279c8b94f5bafa5` |
| Expected local transition record | `31961d14644bd2d9c5994a34d860747dc00666c6b9f5e8489cfd84a32691992a` |
| Paired guide Worker | `cd7e9b95dbdc480b5c87487598acf60f165d3efeb7e1943c40e2245f72fda09f` |
| Paired community Worker | `9677f1f8d1567dc262a006bd668fd403a62a7649dba24734289ab0ee2ab22a3d` |

### Offline package comparison

These are **predictions**, computed from checked configuration and schema copies. There is no new saved version. The previous packages reproduced the service records of unpublished guide 18 and community 15. A matching prediction still needs a separate comparison to the actual saved record and a decision by the owner. Each row refers to a different site and stage.

| Domain | Stage | Predicted stored SHA-256 |
|---|---|---|
| cawmmunity.codes | first | `e659519344c7c3268f93d5c3335f0b87b2b72a0f83b9ae3713c2ef0bbc501210` |
| cawmmunity.codes | paired | `d4589878dc3e1a8d62a8e05e830bbb77b93b7bfad7ffb490298b9dfc8c9c5513` |
| cawmmunity.tech | first | `57b475c883c4a02b82beb211a1588c4d4f577a1d02ca5e9eae3fdb6d2543d4a7` |
| cawmmunity.tech | paired | `164dfaa83551e29d12184f196bbe5c89d96eb5333f80fcf1fb379bbb47d98d37` |

## Reproduce without a host or real accounts

Install the locked dependencies in a fresh LF checkout using the [build instructions](../reading/README.md#reproduce-the-reading-sites). Use Node 24.20.0, Python 3.10.12 and the [Playwright setup](../reading/QA.md). Run from the repository root with space for several copies of both Workers. The output directories must be new. The steps after installation use local inputs.

~~~sh
set -eu
a=sites/reader-review
work=$(mktemp -d)
node sites/build.mjs
bash sites/reading/rebuild.sh "$work/paired"
node --test "$a/separate.test.mjs"
node "$a/separate.mjs" "$work/paired/preview" "$work/first"
node sites/agency/artwork.mjs "$work/first/preview"
node "$a/transition.mjs" "$work/paired/preview" "$work/proof"
cmp "$work/first/separate.json" "$work/proof/separate.json"
sha256sum "$work/first/separate.json" "$work/proof/transitions.json"
python3 -B "$a/reader_test.py" "$work/first" "$work/proof/pages" "$work/paired"
python3 -B "$a/check_delivery.py" "$work/first" "$work/paired/preview" "$work/proof/pages"
for engine in chromium firefox webkit; do
  python3 -B "$a/check_capture.py" "$work/first" "$work/paired/preview" "$work/proof/pages" "$work/local-$engine" "$engine"
done
mkdir "$work/routes"
for mode in old first next both; do
  for engine in chromium firefox webkit; do
    set --
    if [ "$mode" = old ]; then set -- --language fa; fi
    python3 -B "$a/crossing.py" "$work/proof/pages" "$work/routes/$mode-$engine.json" \
      --mode "$mode" --engines "$engine" "$@"
  done
done
python3 -B "$a/routes.py" "$work/routes"
mkdir "$work/fee-links"
for engine in chromium firefox webkit; do
  for mode in first next both; do
    python3 -B "$a/crossing.py" "$work/proof/pages" "$work/fee-links/$mode-$engine.json" \
      --mode "$mode" --engines "$engine" --availability
  done
done
~~~

For accessibility, use the pinned local copy of axe-core from [these instructions](README.md#accessibility-tests). Pass its path in `lib`.

~~~sh
python3 -B "$a/access_first.py" "$work/first/preview" "$lib" "$work/first-axe.json"
~~~

- The synthetic exercise reconstructs six Workers. It tries five combinations in four fresh processes each. Each sequence seeds a database, backs it up, restores into a disposable copy, uses new code, rolls the code back, then switches forward again. It checks profiles, posts, replies, images, follows, likes, export, duplicate submission, erasure and name reuse. Writes made before each switch must survive. The original database and backup remain unchanged. Authentication is simulated.
- The browser test fulfills requests from local Worker captures or aborts them. It blocks service workers. Chromium also uses offline mode. In Firefox and WebKit GTK offline mode stopped navigation before local interception. Those runs use interception with a loopback-only proxy fallback. An early concurrent WebKit run closed. Run the engines sequentially. Keep failures and retries separate.
- The old pairing **must** fail exactly 18 section links in Persian. Errors loading a page do not count. For the other combinations expect 216 successful route checks across three engines, two widths, three links and four languages. The next and paired checks require the selected language to arrive. The first checks require an ordinary legacy link. The results check URL, destination element and rendered visibility. A link inside a collapsed menu may be invoked programmatically. This does not establish menu discoverability, scroll placement, real Safari, assistive technology behavior or the performance of a live site.

- For release 6 all 216 intended links passed and the mismatched versions reproduced the 18 broken links. The separate fee-link run passed in all 72 cases. It selects a language, opens the availability panel with the keyboard and follows the visible guide link to the community calculator. Expect 72 entries for the compatible pairings. Keep these files outside the routes directory to avoid mixing the two sets.

## Check a saved or released site

The local delivery test compares the homepage, Ledger document and five CSS or script responses per worker, including the language reader. It rejects the other rollout's script and missing response policies. The local capture rehearsal loads only pinned assets from those saved responses. It checks the language selector, explains unavailable actions and opens the Ledger and community fee example at two viewport widths. It neither authenticates the actual host nor simulates its cookies. The public checks still need signed-out reads of the actual domains. For optional visual records, append `--captures` with a new directory to each public check.

For an owner with a saved archive and a digest read separately from the hosting service, substitute the exact domain, local archive and `sha256:…` value. The following verifies the saved representation and makes no network request.

~~~sh
python3 -B "$a/check_first.py" "$work/first/separate.json" "$domain" "$archive" "$host_digest"
~~~

Only after authorized publication of that specific version, use **one** of the following signed-out checks at the appropriate step. The first command expects a compatibility build. The second expects the paired build. Both check the actual language script because both builds have the same homepage. Neither command deploys anything.

~~~sh
python3 -B "$a/public_first.py" "$work/first" "$domain" "$work/live-first.json" --after-publication
python3 -B "$a/public_first.py" "$work/first" "$domain" "$work/live-paired.json" --after-publication --paired "$work/paired/preview"
~~~

Verify the publisher's version record independently. Record unexpected edge changes and review any provider-added script separately. Repeat signed-out checks on real Apple devices and try all three links from the visible menus. Press Back and check the reader's original language. Local checks provide no approval or proof of current publication.
