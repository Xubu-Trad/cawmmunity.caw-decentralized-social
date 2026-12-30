# First Light • Reading 17.4.8

This is a website change. Independent custody of ordinary archive responses, an outside reference and a witness remain unconfirmed. There is no recovery window. The [single coordination notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) controls the exercise. The code here cannot demonstrate a second operator, restore a funded account or authorize a public network.

## What to try

Open **Theme → More themes**. Roseglass uses a stained glass rosette and drifting petals. Northlight looks across a frozen valley toward the aurora. Tap the scene, pause it, switch on reduced motion or make the selected theme the base for your own design. Each collection has 48 different stills. Device preferences stay in the browser. These controls also work signed out.

[The Japanese Journal review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/107#issuecomment-8172459619) identified two issues after verifying the previous five changes.

- Quote used to append to a draft every time. The new editor adds each exact reference line once and shows the original words already present in the view. A quote of the reply target reuses the existing card. A typed link cannot trigger a source lookup. Removed or absent sources get no fabricated text. A card neither adds characters to the message nor copies somebody else's media.
- Cancel, close and Escape clear the untouched line the editor placed in an empty draft. An edit, a prior draft or an attachment protects the draft. The browser still holds unsent writing only in the open tab. A reload can lose it.
- The former read button represented one render’s local state and reset on refresh. Removing it avoids an inaccurate reading history. No persistent reader tracking was added.

## How the site stays within the existing limit

The build keeps its strict 32 MiB Worker guard. The 829 prior WebPs on each site pass through a reversible byte encoding. Two safe ASCII characters hold thirteen bits, compared with twelve in two base64 characters. Build and runtime checks compare the original bytes. This is storage encoding. It never decodes a pixel, resizes an illustration or asks the browser to fetch a different version.

The four primary images per new theme live in each site. Secondary scenes are indexed by their exact same-origin filenames. The browser receives only the requested WebP. The server can fetch one of eight public, fixed, content-checked collections from [the pinned gallery](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/e521fe9a22750001f359a1c741353b3cbe9668b7/sites/common-room/first-light/gallery). No query, profile, cookie, language, browser request headers, draft, wallet or visitor-chosen URL is forwarded. GitHub and the hosting provider may observe file requests and their timing. Selecting a theme can therefore reveal demand for that collection. Pages retain their existing content policies. No external script or HTML is loaded.

Each response must be complete and fit the predeclared byte budget. Length and SHA-256 cover the whole group before the selected range is served. Redirects, timeouts, invalid cache bytes and source errors cannot install an image. Cache hits in shared storage are checked again. Only verified bytes enter the small in-memory cache. A missing secondary scene falls back to the embedded Journal or Boards image with no-store and X-CAW-Art set to cover. Verified scenes carry X-CAW-Art set to verified. No permanent availability claim is made for GitHub or its cache. Other pages and all existing themes remain usable if it disappears.

The two sites publish static copies of the previous 28 language files for open tabs. The first two fields of each new language file reconstruct the prior bytes. A new third field carries just that language's additional wording. The browser checks size, integrity and allowed keys. English loads with the page. Other languages use one verified file per selection. Preliminary translations retain the existing label.

## Reproduce or mirror the pictures

Use Node 24 in this directory with a verified checkout, including the binary data in gallery. Supply a new destination whose parent already exists.

```sh
node restore-art.mjs ../local-art-copy
```

The command has no network calls. It validates the index, input hashes, boundaries, image types, dimensions and all resulting files. Copy the 96 resulting WebPs to a static mirror's public directory to use the same filenames offline. Treat the mirror's source revision as a separate trust decision.

For an additional collection, use unique lower-case names, reviewed still WebPs and a manifest in the existing gallery format. Pin its immutable commit, update the allowlists, labels, fallback notice and test expectations, and compare the deployed files. The [paired build and budget check](GALLERY-BUDGET.md) now support an explicit `--on-demand=roseglass,northlight` option. Add any future collection to the reviewed list before selecting it. With the option enabled, the site can serve all 48 pictures in a selected collection on demand and fall back to local Moonlit Vale images during an outage. The published version deliberately embeds the eight new covers for better availability. Catalogue labels, indexes, hosting limits and cache capacity still have a cost. A catalogue test cannot promise capacity for an arbitrary number of themes.

## Release checks

The paired builder takes the same pinned Reading 17.3 base as the other First Light releases. A new output directory is required. Set CAW_TECH to the absolute path of the generated cawmmunity.tech directory, CAW_BEFORE to the base pair, and CAW_PLAYWRIGHT to the local browser driver if it is outside the normal module path. A browser executable may be selected with CAW_BROWSER.

```sh
node build.mjs BASE_PAIR NEW_PAIR preview YYYY-MM-DD
node --test --test-concurrency=1 --test-timeout=90000 *.test.mjs
node journey.mjs local NEW_PAIR NEW_GALLERY_RESULTS chromium gallery
node journey.mjs local NEW_PAIR NEW_WRITING_RESULTS chromium folios
```

Use new evidence directories for each run. The browser fixtures use invented accounts on loopback only. Repeat with Firefox and WebKit where available. For a published build, substitute its full Git revision for preview, then run `public-files.mjs codes PAIR NEW_REPORT` and the equivalent for tech. The live checks read public files without credentials. The signed-in writing test always stays local. Emulated sizes do not establish physical device compatibility.
