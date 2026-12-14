# community.CAW websites and public Journal

| Intended host | Source | Web root after build |
| --- | --- | --- |
| `cawmmunity.tech` | [Project entrance](tech/index.html) | `sites/dist/cawmmunity.tech/` |
| `cawmmunity.codes` | [Developer guide](codes/index.html) | `sites/dist/cawmmunity.codes/` |

Neither site needs a wallet. The calculator uses the [manifesto appendix](../sources/primary/manifesto-pinned.md) for four example actions. It omits network gas and username registration. The receipt switch compares two views of the [local replay](../docs/POST_PEER_CHECKPOINT.md). The guide checks the SHA-256 of a selected [sample file](../integration/local-console/registration/samples/peer-check/located.json) in memory using Web Crypto. Receipt files stay in the browser. The comparison establishes a byte match only. Run the separate receipt checks for inclusion.

Neither page sends transactions. In the HTTPS developer guide, **Compare blocks** contacts PublicNode and the selected peer (ethPandaOps or Tenderly). [Verify account state](../release/sepolia/browser/README.md) uses Lodestar and a separate choice of ethPandaOps or PublicNode. This proof lookup sends account-derived keys to the selected execution provider if a deployment is supplied. [Browser review package](../release/sepolia/browser/review.md). Compare blocks checks header agreement only. It sends only chain and block requests after a click. The providers see the visitor's IP address. A saved file contains two execution headers and observation metadata. See the [offline check and limitations](../release/sepolia/observer/README.md). The proposed `testnet.cawmmunity.tech` host has no application in this bundle. See the [Sepolia preparation record](../release/sepolia/README.md).

After packaging, run `python3 sites/test-observer.py` with Playwright and Chromium. It intercepts all requests, checks the download and tests rejection and retry at desktop and mobile sizes. Only the developer build includes the comparison code. The offline companion gives the CLI command.

## Reproduce from a reviewed checkout

Use Node.js 24.20.0 from the repository root. Install the locked browser reader dependencies for the developer guide. See [browser state verification](../release/sepolia/browser/README.md) for live and local checks.

```sh
npm ci --prefix release/sepolia/browser --ignore-scripts
node sites/build.mjs
node sites/build.mjs --check
```

The first command writes 73 public assets and 74 developer assets, including a local companion page for offline viewing. Keep the [native WebPs](../integration/local-console/registration/web-art) in the checkout. The two websites and the local app use the same full-size chapter art. On the two canonical domains, the script directs companion links to the other domain over HTTPS and preserves section anchors. The sample conversation and directory work offline. Shared posts require the public service described below. Record the commit you reviewed since the branch can move.

The Theme menu pairs each public landscape with a different scene in the guide. **The Moonlit Vale** (`?theme=vale`) opens on first visit. Its twelve character-free panoramas cover the Journal, the guide and the Boards. The website keeps an explicit preset or saved personal design. Select **A Hunter’s Dream** to restore the original character art. Press Moon silver five times in the same picker session to unlock **A Hunters Dream 2**. Five presses of the 5 key also work. Companion links carry the preset, including `?theme=hunter&sigil=5` for the unlocked scene. The other IDs are `dream`, `xubu`, `eileen` (labeled “teh crow”), `cipher`, `gilgamesh`, `enkidu`, `shiba` and `punk` (Neon Cryptopunk). Name, save, rename or remove up to eight personal combinations of illustration, accent and background. These designs stay in browser storage on the current domain.

New visitors start in black Moonlit Vale. Both sites retain saved choices. The full-screen opening on the public homepage gathers a flock of crows into the current accent’s seal, then fades through stone into smoke. It ends automatically, on Escape or on Skip intro. Direct section links and reduced-motion preferences bypass autoplay. Replay intro is available on the homepage. With scripting disabled the original landscape, static guide and project text remain available.

Move across a banner or tap it to bring out its details. On the Boards, try the eyes of Xubu, Gilgamesh or Shiba. The corner control pauses the motion. The public and guide Xubu entrances use separate 2172 × 724 paintings. The [Hunter’s Moon preview](https://cawmmunity.tech/?theme=vale&hunters-moon=1#top) forces the visitor’s special appearance. The normal scene uses the device’s local calendar day for each [Hunter’s Moon](https://www.timeanddate.com/astronomy/moon/hunters.html) from 2026 through 2037, using [US Naval Observatory lunar phases](https://aa.usno.navy.mil/data/MoonPhases). Extend the table in `motion.js` for later years.

The opening plays [Mish7913’s field recording of a hooded crow](https://freesound.org/people/Mish7913/sounds/741365/) under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), with a lower level, short reflections and a fade. Sound starts enabled. The small speaker at bottom left or **M** toggles the saved preference. If autoplay is blocked, tap the illustration or use Replay intro. Skip and Escape also stop playback.

In **Theme → Create your own theme**, select a base illustration, color and paper. Add a JPEG, PNG or WebP, adjust the focus and pick constellations, embers, rain or a still image. Preview the design before saving. The editor decodes and re-encodes the image locally. **Download banner file** creates a portable `.caw-banner.json` containing the image and a small set of rendering choices. Import this file through the same picker on the other site. Anyone with the file can view the image. Scripts, SVG, remote embeds and arbitrary HTML are unsupported. Designs stay in browser storage on the current origin. The original chapter art remains on the boards.

After packaging, run `python3 sites/test-custom-banners.py`, `python3 sites/test-motion.py`, `python3 sites/test-artwork.py` and `python3 sites/test-browser.py` with Chromium installed for Playwright.

The second command checks the packaged files against the sources and the tracked [SHA256SUMS](SHA256SUMS). It rejects changed, missing or unexpected output files. Use `node sites/build.mjs --record` only to prepare new checksums for a reviewed change. A checksum proves a match to the retained bytes. It cannot establish who produced them or what a remote host serves.

For a local preview, open either built `index.html` or use Python 3 on loopback in separate terminals.

```sh
python3 -m http.server 8100 --bind 127.0.0.1 --directory sites/dist/cawmmunity.tech
python3 -m http.server 8101 --bind 127.0.0.1 --directory sites/dist/cawmmunity.codes
```

With Python Playwright and its Chromium browser already installed, run `python3 sites/test-browser.py` after the build. This opens both packaged roots offline at 320, 390, 820 and 1440 pixels. It checks layout, navigation, fee totals, the receipt switch, copy buttons, and matching, altered and oversized sample files. The canonical URL checks intercept requests locally, so they cannot establish DNS or certificate status. No external requests are needed. Use `--screenshots /path/to/existing/folder` to capture both sites at 390 and 1440 pixels.

## Journal and Boards

Guests can read the [Journal](https://cawmmunity.tech/#journal) and all 29 [Boards](https://cawmmunity.tech/#boards). Sign in with ChatGPT to choose a website handle, add a public portrait and bio, post up to 420 Unicode characters, reply, follow, like, reCAW or remove your own posts. The website stores a digest of the hosting identity, profile, posts and interactions in a shared database. The portrait editor uploads a square JPEG thumbnail. Never upload sensitive information. A website handle is separate from an NFT username. There is no settlement, private messaging or CAW charge on this hosted service.

The optional local app links open a user-selected loopback port (default 34736) only when clicked. See [local social setup](../integration/local-console/registration/SOCIAL.md). To exercise both public entry links, run `python3 test-live-boards.py --separate-relay --public-entry` and `python3 test-social-browser.py --separate-relay --public-entry` from that directory, each against a fresh disposable legacy deployment. The first page is the packaged website with its shared service offline. The default local app now uses [funded username accounts](../integration/local-console/registration/SOCIAL.md#fund-a-username). Run `python3 test-funded-browser.py --separate-relay` for the signed desktop and phone flow. Hosted posts remain free and separate from the local ledger.

For the public layer run `node --test sites/test-journal.mjs sites/test-flock.mjs sites/test-worker.mjs sites/test-audio.mjs` and `python3 sites/test-flock-browser.py`. The latter uses a loopback test host with SQLite and two simulated sign-ins. These tests never write to the public site.

The Journal and Boards accept up to four images per post or reply, with optional descriptions. Select JPEG, PNG or WebP files up to 10 MiB each. The browser prepares JPEGs of at most 224 KiB each. Readers can open the pictures at their stored size. The hosted worker requires the additive [photo migration](drizzle/0001_note_photos.sql). Existing entries start with empty galleries. The [local EVM client](../integration/local-console/registration/post-media.md) has separate storage and message limits.

## Hosting and recovery

For the shared Journal, use the public project with the platform-managed `d1` binding set to `DB` in `.openai/hosting.json`. Copy [flock-api.mjs](flock-api.mjs) and [drizzle](drizzle/) beside the builder. The hosting gateway must supply the authenticated visitor header and strip visitor-supplied values. Never deploy the local test host. A plain static mirror can only display the offline samples. Retain database state separately when updating the public service. A static archive contains no accounts or posts.

The optional [Worker builder](build-worker.mjs) adds HTTPS 308 redirects from each exact www hostname to its own apex, preserving path and query. Use a separate project per domain. With the existing project ID in `.openai/hosting.json` and no static directory binding, copy that domain's complete web root to `public/` and run `node /path/to/sites/build-worker.mjs` in the hosting checkout. It embeds the files in a single ESM entry and copies the hosting manifest to the output. Run `node --test sites/test-worker.mjs` from the review checkout for offline routing tests. A static mirror needs its own redirect and TLS configuration.

Retain the reviewed source revision and a copy of the manifest separately from the host. Serve just the designated web root as static files with HTTPS, HTML, JavaScript, CSS and SVG content types and `index.html` as the directory default. Keep application services and personal configuration outside the web root. Check both domains, HTTPS certificates, file digests and cross-page navigation separately before announcing availability.

To restore or roll back, build a fresh copy from the retained revision and run the verification command. With GNU coreutils you can also run `sha256sum -c /path/to/retained/SHA256SUMS` from inside `sites/dist/`. Once verified, switch the affected web root and repeat the hosted checks. Nothing in the build or browser tests publishes files or changes DNS.

## Design sources

The CAW mark and circuit crow reuse the project’s offline entrance artwork. The gallery combines portal illustrations with panoramas for the dark-haired hunter and Neon Cryptopunk. Run `python3 sites/test-artwork.py` after packaging to check gallery dimensions and topic crops in Chromium. The former small stacked sheets are historical assets. The build reads the individual 2172 × 724 paintings and 1145 × 1374 plates directly, preserving the original pixel dimensions. Only a refresh of those WebPs via `node sites/pack-web-art.mjs` requires the original production PNGs and FFmpeg. The heading font is [Cinzel](cinzel-license.txt). The opening draws the three-bird mark, stone relief, decorative wedges and smoke locally on a canvas. See the repository’s [licensing scope](../LICENSE_STATUS.md) before reusing artwork.

## Joining and leaving the hosted Journal

[First steps](https://cawmmunity.tech/#welcome) offers plain light and dark reading modes. [General discussion](https://cawmmunity.tech/#journal/general) is an additional hosted conversation for questions, feedback and ideas. The 29 existing topics still map to the local app.

[Privacy and leaving](https://cawmmunity.tech/#privacy) is available before sign-in. From My profile, download a caw-journal-v1 JSON file. It contains the public profile and portrait, outgoing follows, reaction references and active posts in ascending ID order. Each post includes its board, parent ID, millisecond timestamp, text, base64 JPEGs and corresponding descriptions. No login hash or retry ticket is exported. The download reads one post at a time. Pause editing while downloading and check the file before deleting. The export is a personal copy, not a consistent database snapshot or a credential for another host.

Deletion requires the current profile ID and typed name. One D1 batch replaces the provider link and handle with a random marker, clears the bio, portrait and post content, and removes associated follows and reactions. Numeric references remain for thread continuity. Another person can reuse a released handle. References in other people's writing and downloaded copies may persist. Host backup and log retention are unverified.

ChatGPT remains the hosted sign-in provider. The platform supplies identity at dispatch. A replacement host must supply its own trusted authentication adapter and database. Reusing a name or importing JSON must never establish account ownership. Provider revocation, verified migration to another identity and automatic import remain open.
