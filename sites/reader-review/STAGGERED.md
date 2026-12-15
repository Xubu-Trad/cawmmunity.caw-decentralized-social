# Releasing the guide and the community site at different times

**HOLD** · No authorization, migration, wallet action or public release. This directory adds an optional build and review tools to [the reading candidate](../reading/README.md). [Release 4](../reading/README.md) keeps the two link formats from [#93](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/93) and the contrast treatment from [#95](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/95). It corrects an expiry mismatch in the Ledger and its Japanese copy. Use this order for a staggered publication. The earlier instructions for checking one site by itself do not cover the links between versions.

People who choose فارسی and follow the guide's Journal link expect to land in the Journal. A paired site sends `#~fa/journal` so the new reader can choose Persian and then open `#journal`. A site still running the previous version does not understand that format. Journal and Boards remain hidden. The account proof section exists on the guide but the marked link fails to address it.

The first site now sends plain section links across domains. When it receives a marked link from the second site, it still understands the language. Each site remembers its own choice. A legacy site still displays English. Once both sites support language selection, use the paired versions to carry the language both ways. No query parameter, browser fingerprint or shared login is needed for that handoff.

## Choose a path

Only the existing public versions below have hosting numbers. `A` means the first site with the compatibility change. `P` indicates the final paired reader. Guide drafts v15 through v19 and community drafts v12 through v16 are superseded. Never choose those drafts for this release. Match the exact source, worker and stored archive for each new site separately before requesting approval.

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

The only differences from the paired release 4 inventory are the two copies of `i18n.js`. No catalog, fee rule, theme, illustration, ledger file, API or schema change.

| SHA-256 | Value |
| --- | --- |
| Paired `sites/reading/candidate.json` | `0f48b4586ee93bf7cad24f2dafec6e43b89ca66bdc69ff84a773acf7900c2449` |
| First `separate.json` | `8a4a9f2b1ace9493c4b0615a080b9f0900bbd63519e11addd5701ede475d6ed8` |
| First `preview/SHA256SUMS` | `96db4eb3299879cd224ffc1389f8dde070532f449bad312317334ee4f9924598` |
| First guide Worker | `6a920af0ba699921c73a26dd2d421f9318d5a26a0c64d4cc188a7218fe763c57` |
| First community Worker | `9985d1773da5b58e13ac9e047c64d6b4c0f66bc65af2da1a66fd17aa9e7a6aeb` |
| Expected local transition record | `49034ee3e93ef585491170cba3d259f8ec3a52ed87976ea58b3c485764d2d51a` |
| Paired guide Worker | `82dedde170004e0b19c3375b431a73a625cbbdd7f3395c129eee8e229e3985a6` |
| Paired community Worker | `0073632b884115c935f732abef69cfb7b8d03f3322c9cfb9f3168e81cf82f060` |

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
