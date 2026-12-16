# Releasing the guide and the community site at different times

**HOLD** · No authorization, migration, wallet action or public release. This directory adds an optional build and review tools to [the reading candidate](../reading/README.md). [release 5](../reading/README.md) keeps the two link formats from [#93](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/93) and the contrast treatment from [#95](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/95). It retains the Ledger expiry correction and explains which actions are available before testnet. Use this order for a staggered publication. The earlier instructions for checking one site by itself do not cover the links between versions.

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

## Identify the first release

The only differences from the paired release 5 inventory are the two copies of `i18n.js`. No catalog, fee rule, theme, illustration, ledger file, API or schema change.

| SHA-256 | Value |
| --- | --- |
| Paired `sites/reading/candidate.json` | `8827ee49527fbafab240f84a045ba56c927c11bb6538d4d321fda209cefae99a` |
| First `separate.json` | `2d9eb39b56513f8e1b52ec0fa2ea9d025dd5f16f280e6f1b089612db0e8ac3ee` |
| First `preview/SHA256SUMS` | `e682904ed429bd9330fd2d0f5a4596788e6075fb4f022027809d9c813af29355` |
| First guide Worker | `ec6e658c72db142bbdee641f4e7b181438d219323f4d07cab611185e3e90d5eb` |
| First community Worker | `58dbfd334dc1dcdf89c542047da10469b80506ae1e843e9143fa51df533406a4` |
| Expected local transition record | `a05e7b5f8e7b0d8a1313d5bb9c19154593a296ce6f00ee5e00002aae86f5fa06` |
| Paired guide Worker | `191b23e0f645eda5b4b1608898cb841eb60fbe8612d6b73710c66cb7f629faff` |
| Paired community Worker | `beab99d87f80ca67b9acf5b5abed05563371f0417463f9bc89b6a4c06430952e` |

### Offline package comparison

These are **predictions**, computed from checked configuration and schema copies. There is no new saved version. The previous packages reproduced the service records of unpublished guide 18 and community 15. A matching prediction still needs a separate comparison to the actual saved record and a decision by the owner. Each row refers to a different site and stage.

| Domain | Stage | Predicted stored SHA-256 |
|---|---|---|
| cawmmunity.codes | first | `241d352c8f5265d36d334b9065f0840240b276970610e71cec3a4725803bb618` |
| cawmmunity.codes | paired | `dafbd7facf0ae72d4832f6b26163a83b2ef577953ba278fa57652f3fa5168e8a` |
| cawmmunity.tech | first | `d2c32151a07039a3b31513becfb1d7439c30de4ecbd835c5ca8ee501f068219d` |
| cawmmunity.tech | paired | `24150295a02e9d284952a8fef7f4150aaa2233aee599afbdf3e9d2b8345e69d2` |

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
~~~

For accessibility, use the pinned local copy of axe-core from [these instructions](README.md#accessibility-tests). Pass its path in `lib`.

~~~sh
python3 -B "$a/access_first.py" "$work/first/preview" "$lib" "$work/first-axe.json"
~~~

- The synthetic exercise reconstructs six Workers. It tries five combinations in four fresh processes each. Each sequence seeds a database, backs it up, restores into a disposable copy, uses new code, rolls the code back, then switches forward again. It checks profiles, posts, replies, images, follows, likes, export, duplicate submission, erasure and name reuse. Writes made before each switch must survive. The original database and backup remain unchanged. Authentication is simulated.
- The browser test fulfills requests from local Worker captures or aborts them. It blocks service workers. Chromium also uses offline mode. In Firefox and WebKit GTK offline mode stopped navigation before local interception. Those runs use interception with a loopback-only proxy fallback. An early concurrent WebKit run closed. Run the engines sequentially. Keep failures and retries separate.
- The old pairing **must** fail exactly 18 section links in Persian. Errors loading a page do not count. For the other combinations expect 216 successful route checks across three engines, two widths, three links and four languages. The next and paired checks require the selected language to arrive. The first checks require an ordinary legacy link. The results check URL, destination element and rendered visibility. A link inside a collapsed menu may be invoked programmatically. This does not establish menu discoverability, scroll placement, real Safari, assistive technology behavior or the performance of a live site.

## Check a saved or released site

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
