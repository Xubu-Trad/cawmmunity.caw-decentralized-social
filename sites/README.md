# community.CAW static sites

| Intended host | Source | Web root after build |
| --- | --- | --- |
| `cawmmunity.tech` | [Project entrance](tech/index.html) | `sites/dist/cawmmunity.tech/` |
| `cawmmunity.codes` | [Developer guide](codes/index.html) | `sites/dist/cawmmunity.codes/` |

Both pages are read-only. The public receipt switch uses two fixed views of the [local replay](../docs/POST_PEER_CHECKPOINT.md). Neither page requests a wallet, contacts a node or signs anything. The proposed `testnet.cawmmunity.tech` host has no site or application in this bundle. See the [Sepolia preparation record](../release/sepolia/README.md).

## Reproduce from a reviewed checkout

Use Node.js 24.20.0 from the repository root. No dependencies are required for the websites.

```sh
node sites/build.mjs
node sites/build.mjs --check
```

The first command writes five files per web root. Each includes both HTML pages, a shared stylesheet and two local SVGs. Each page links to the companion copy on its own host. Either folder can stand alone under a subpath or open directly from disk. Source links lead to GitHub and require a network connection when followed. The branch can move, so record the exact commit you reviewed.

The second command checks the packaged files against the sources and the tracked [SHA256SUMS](SHA256SUMS). It rejects changed, missing or unexpected output files. Use `node sites/build.mjs --record` only to prepare new checksums for a reviewed change. A checksum proves a match to the retained bytes. It cannot establish who produced them or what a remote host serves.

For a local preview, open either built `index.html` or use Python 3 on loopback in separate terminals.

```sh
python3 -m http.server 8100 --bind 127.0.0.1 --directory sites/dist/cawmmunity.tech
python3 -m http.server 8101 --bind 127.0.0.1 --directory sites/dist/cawmmunity.codes
```

With Python Playwright and its Chromium browser already installed, run `python3 sites/test-browser.py` after the build. This opens both packaged roots offline at 320, 390, 820 and 1440 pixels. It checks layout, local assets, navigation, expandable sections and the receipt comparison using pointer and keyboard input. External GitHub links are never fetched during this test.

## Hosting and recovery

Retain the reviewed source revision and a copy of the manifest separately from the host. Serve just the designated web root as static files with HTTPS, HTML, CSS and SVG content types and `index.html` as the directory default. Keep application services and personal configuration outside the web root. Check both domains, HTTPS certificates, file digests and cross-page navigation separately before announcing availability.

To restore or roll back, build a fresh copy from the retained revision and run the verification command. With GNU coreutils you can also run `sha256sum -c /path/to/retained/SHA256SUMS` from inside `sites/dist/`. Once verified, switch the affected web root and repeat the hosted checks. Nothing in the build or browser tests publishes files or changes DNS.

## Design sources

The typography and green low-light palette come from the local registration portal’s [night styles](../integration/local-console/registration/night.css) and [display styles](../integration/local-console/registration/dream.css). The CAW mark and circuit crow reuse the project’s offline entrance artwork. See the repository’s [licensing scope](../LICENSE_STATUS.md) before reusing artwork.
