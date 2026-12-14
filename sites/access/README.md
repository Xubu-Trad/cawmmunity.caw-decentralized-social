# Community.CAW in English and Japanese

日本語の試用版です。画像を見るだけなら、ログインもウォレットも不要です。[画面と確認のお願い](REVIEW.md)からご覧ください。試用版では実際の投稿や送金はできません。

[See the screens](REVIEW.md) · [Engineering handoff](HANDOFF.md) · [Language audit](AUDIT.md) · [Review history](FEEDBACK.md) · [Sepolia recovery](../../release/sepolia/replay/beacon/README.md)

This is an opt-in review build for two sites. **Production localization is BLOCKED.** The published sites, wallet permissions, contracts and release stage are unchanged. The public Journal is hosted. All of its topics are public, including Whispers. A hosted name cannot authorize NFT actions. This preview uses disposable profiles in automated tests and a signed-out local reader for manual review.

## Read the preview

Use an exact checkout with LF files, Git, Node.js 24.20.0 and the [site prerequisites](../README.md). Commands below start in the repository root. Choose a new output path. Building keeps the original English pages available under `reference.html` and `technical.html` and preserves the prior artwork.

~~~sh
set -eu
sha256sum -c sites/access/SHA256SUMS
node sites/access/check.mjs
node --test sites/access/check.test.mjs
work=$(mktemp -d)
node sites/access/build.mjs "$work/local"
preview="$work/local/preview"
(cd "$preview" && sha256sum -c SHA256SUMS)
node sites/access/preview.mjs "$preview"
~~~

Select the first local URL for Japanese, the second for the guide or the third for English. The local preview binds only to 127.0.0.1, serves the .tech project and its guide mirror, and starts with an empty Journal. Press Enter in the terminal to stop. The temporary database is discarded. Browser preferences may remain. Do not enter private information. The original-source links leave the local preview.

The new output has 186 paths across the two host folders. SHA-256 of `preview/SHA256SUMS` should be `5906b3b0db9b1998388e238e13bfbedecfc37d5c54e19c45201e9ded09469099`. Each host includes the other site's view for local navigation. [The origin check](test-origins.py) intercepts both HTTPS hosts inside an isolated browser context and supplies the candidate pages. It neither publishes them nor tests the actual host's login page.

## Reproduce the browser checks

We used Linux, Python Playwright 1.58, Chromium 145, WebKit 26.0 and a Japanese font (Noto Sans CJK JP). Install the matching Playwright engines and their system libraries in your own environment. `CAW_WEBKIT_BIN` is optional for a separately configured WPE launcher. Leave it unset for Playwright's normal WebKit build. Run with assertions enabled. Each width has a fresh test database. Each browser receives only local responses. The temporary worker accepts only two fake test identities.

~~~sh
for engine in chromium webkit; do
  for width in 320 375 820 1280; do
    python3 -B sites/access/test-browser.py "$preview" "$work/$engine-$width" "$engine" --widths "$width"
  done
  python3 -B sites/access/test-origins.py "$preview" "$engine"
done
~~~

Check six passes per width and four cross-origin passes per engine. Test each engine separately if memory is limited. Keep failed logs. An automated visit at a phone width is not a physical phone test. Only the Chromium run captures images. Playwright's WebKit screenshot helper tried to inject an inline style, so the WebKit flow retains the page policy and uses DOM, layout and network assertions.

The separate [wallet exercise](wallet/run.py) uses the [transfer review setup](../../release/sepolia/browser/transfer/README.md) and a private disposable artifact file. `--observation` additionally accepts a fresh read-only sample from the [observer and adapter](../../release/sepolia/browser/adapter/README.md). If the observation has expired, collect a new one. Never turn back the clock to pass the test. Keep generated key material out of source control.

~~~sh
for engine in chromium webkit; do
  python3 -B sites/access/wallet/run.py --engine "$engine" \
    --artifacts "$artifacts" --observation "$observation" --shots "$work/wallet-$engine"
done
~~~

This executes the unmodified transaction builder in a temporary checkout with a display overlay and an instrumented test harness. Check the transaction bytes, original terms, proof labels and confirmation view in both languages. Inspect the [assertions](wallet/checks.py). Never use this exercise to sign or submit a real transaction.

## What to review

- [The two catalogs](messages) have 710 paired keys, including 26 glossary entries, 39 error keys, 90 entries for the decision reader and 157 for the wallet and review. Human review is pending. The original manifesto excerpts, identifiers, transaction fields and reader submissions stay literal.
- [Language selection](locale.mjs) works before login. It switches document language, does local named interpolation and formats ordinary quantities and dates. The preference is local where storage works. Cross-site navigation can carry a supported language in the fragment. Changing it makes no Journal or translation request. The [sample readings](samples.mjs) are local, optional and separate from the interface language.
- [The builder](build.mjs) verifies the preceding Focus inventory, then checks and applies [the bindings](bindings.patch) to a temporary copy of eight scripts. It also builds the two entry pages and offline question reader. A changed parent, missing binding or invalid script stops the build. Prior source and hash lists remain available to reviewers.
- Add future text under stable keys with identical named placeholders. Keep user-supplied values out of HTML templates. Check the [terminology and critical phrases](check.mjs) and add context-specific tests. Another language also needs reviewed labels, selector and route support, font and plural checks, and its own review policy. Never silently fall back to English for an incomplete catalog.
- To review a copy change, generate a **new** candidate inventory with `node sites/access/check.mjs --inventory "$work/candidate.json"`. Diff it against [the pending list](messages/review.json). Each digest binds the key, English and Japanese. The source list covers the consequences behind the wording, including the worker, wallet and trial decisions. Do not replace or sign off a review simply to make a test green.
- `node sites/access/check.mjs --production` must fail. This branch has no mechanism for claiming that a human approved the text. Ask for a fluent review of the actual screens and a second independent review of critical terms. Record exact revisions, comments and corrections before proposing a production change.
