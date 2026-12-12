# community.CAW static sites

| Intended host | Source | Web root after build |
| --- | --- | --- |
| `cawmmunity.tech` | [Project entrance](tech/index.html) | `sites/dist/cawmmunity.tech/` |
| `cawmmunity.codes` | [Developer guide](codes/index.html) | `sites/dist/cawmmunity.codes/` |

Both sites work without a wallet or network provider. The public calculator uses the [manifesto appendix](../sources/primary/manifesto-pinned.md) for four example actions. It omits network gas and username registration. The receipt switch compares two views of the [local replay](../docs/POST_PEER_CHECKPOINT.md). The guide checks the SHA-256 of a selected [sample file](../integration/local-console/registration/samples/peer-check/located.json) in memory using Web Crypto. No file leaves the browser. The comparison establishes a byte match only. Run the separate receipt checks for inclusion.

Neither page sends transactions or connects to a blockchain node. The proposed `testnet.cawmmunity.tech` host has no application in this bundle. See the [Sepolia preparation record](../release/sepolia/README.md).

## Reproduce from a reviewed checkout

Use Node.js 24.20.0 from the repository root. No dependencies are required for the websites.

```sh
node sites/build.mjs
node sites/build.mjs --check
```

The first command writes 27 files per root. Each includes both HTML pages, three stylesheets, three scripts, three SVGs and sixteen WebP scenes. Each page links to a local companion copy by default. On the two canonical domains, the script directs companion links to the other domain over HTTPS and preserves section anchors. Mirrors, local previews and IPFS packages can stand alone under a subpath or open directly from disk. Source links lead to GitHub and require a network connection when followed. The branch can move, so record the exact commit you reviewed.

The Theme menu pairs each public landscape with a different scene in the guide. Green Dream remains the default. Press Moon silver five times in the same picker session to unlock Male Alt. Five presses of the 5 key also work. The menu remembers unlocked artwork when local storage is available. A link to the companion site carries the current preset, including `?theme=hunter&sigil=5` for the unlocked scene. The marker is a shareable visual preference. The other preset IDs are `dream`, `xubu`, `eileen` (now labeled “teh crow”), `cipher`, `gilgamesh`, `enkidu` and `shiba`.

The full-screen opening on the public homepage reads the current accent each time it plays. It ends automatically, on Escape or on Skip intro. Direct section links and reduced-motion preferences bypass autoplay. Replay intro is available on the homepage. With scripting disabled the original landscape, static guide and project text remain available.

The public [Journal](https://cawmmunity.tech/#journal) and [Boards](https://cawmmunity.tech/#boards) are read-only. Their sample feed, test conversation, saved receipts and topic directory run entirely in the browser. Under each main view, an optional link opens the newer local app for people already running it on their own device at port 34736. The sites never contact that port automatically. The published review checkout has an earlier portal. Run `node --test sites/test-journal.mjs` to check the shipped samples and topic destinations. The test reports a skip for local-app comparisons if the newer directory and conversation sources are absent.

The second command checks the packaged files against the sources and the tracked [SHA256SUMS](SHA256SUMS). It rejects changed, missing or unexpected output files. Use `node sites/build.mjs --record` only to prepare new checksums for a reviewed change. A checksum proves a match to the retained bytes. It cannot establish who produced them or what a remote host serves.

For a local preview, open either built `index.html` or use Python 3 on loopback in separate terminals.

```sh
python3 -m http.server 8100 --bind 127.0.0.1 --directory sites/dist/cawmmunity.tech
python3 -m http.server 8101 --bind 127.0.0.1 --directory sites/dist/cawmmunity.codes
```

With Python Playwright and its Chromium browser already installed, run `python3 sites/test-browser.py` after the build. This opens both packaged roots offline at 320, 390, 820 and 1440 pixels. It checks layout, navigation, fee totals, the receipt switch, copy buttons, and matching, altered and oversized sample files. The canonical URL checks intercept requests locally, so they cannot establish DNS or certificate status. No external requests are needed. Use `--screenshots /path/to/existing/folder` to capture both sites at 390 and 1440 pixels.

## Hosting and recovery

The optional [Worker builder](build-worker.mjs) adds HTTPS 308 redirects from each exact www hostname to its own apex, preserving path and query. Use a separate project per domain. With the existing project ID in `.openai/hosting.json` and no static directory binding, copy that domain's complete web root to `public/` and run `node /path/to/sites/build-worker.mjs` in the hosting checkout. It embeds the files in a single ESM entry and copies the hosting manifest to the output. Run `node --test sites/test-worker.mjs` from the review checkout for offline routing tests. A static mirror needs its own redirect and TLS configuration.

Retain the reviewed source revision and a copy of the manifest separately from the host. Serve just the designated web root as static files with HTTPS, HTML, JavaScript, CSS and SVG content types and `index.html` as the directory default. Keep application services and personal configuration outside the web root. Check both domains, HTTPS certificates, file digests and cross-page navigation separately before announcing availability.

To restore or roll back, build a fresh copy from the retained revision and run the verification command. With GNU coreutils you can also run `sha256sum -c /path/to/retained/SHA256SUMS` from inside `sites/dist/`. Once verified, switch the affected web root and repeat the hosted checks. Nothing in the build or browser tests publishes files or changes DNS.

## Design sources

The typography and green low-light palette come from the local registration portal. The CAW mark and circuit crow reuse the project’s offline entrance artwork. The original WebPs use the portal’s dream and checkpoint panoramas and the first and fifth panels of each preset's first sheet. The two Male Alt panoramas are new illustrations generated using the two Dream scenes as references. The opening draws the three-bird mark, stone relief, decorative wedges and smoke locally on a canvas. See the repository’s [licensing scope](../LICENSE_STATUS.md) before reusing artwork.
