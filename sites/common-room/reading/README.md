# The Common Room · Reading 17.1

This record covers the earlier release. For the current homepage layout, deployment status and rollback versions, see [Reading 17.2](../display/README.md). The reading and translation features below carry forward.

[Open the Journal](https://cawmmunity.tech/) · [Practice with imaginary funds](https://cawmmunity.tech/#wallet) · [Developer guide](https://cawmmunity.codes/) · [Changes since Reading 17](../README.md) · [Website source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/ce7a67707d4c0a55e417238a2f527c9374ec278c/sites/common-room) · [Release observations](public-171.json) · [Build hashes](build-171.json)

A new visitor chooses a reading language first. The picker has 29 choices. Preliminary translations are marked. Change the language later from the header. The preference stays in that browser. Following a link between the sites also carries your language to the other site.

## Reading posts and replies

The Journal can display public text in your language and reveal the original with one tap. It tries local phrases first. A built-in set of 38 expressions per language can handle familiar combinations and preserve punctuation and emoji, even in a browser without translation support. For other text, the browser needs an on-device translator for that pair. A script or vocabulary cue can suggest a source language when the browser cannot identify it. Short or ambiguous text can stay in the original.

Open the language picker and expand **Translate on this device** if your browser offers it. Choose a fallback source for unclear messages. You can still correct one message or go back to **Automatic**. The site checks support without sending a post, author, draft or thread to a translation provider. The browser may need a language model. Choose a download explicitly. An unavailable pair leaves the text intact. Reading assistance can be switched off.

During the public checks, fresh Chrome and Edge profiles both recognized the built-in Japanese example. Chrome offered English to Japanese, Spanish, French and Simplified Chinese downloads, with Persian unavailable. Edge reported all five unavailable. Neither exposed a ready detector. No model was installed for this check. Quality across languages and real devices is still open. A controlled translator used during local testing checks the interface and ordering of results, not the accuracy of an arbitrary translation.

### Actual on-device Japanese translation

In a [separate signed-out check](model171.json), Chrome 159 offered an English-to-Japanese language pack. The tester selected the download in a temporary profile and switched the source selector back to **Automatic**. With the page then offline, the live reader translated a fictional English post and nested reply outside the phrase list. Both results contained Japanese script, each original could be restored, and the page made zero further requests. The two messages existed only in the test tab. This checks automatic rendering with an installed pack. A native reader still needs to assess the wording.

[Repeat this optional test](model171.mjs) with Node Playwright and an installed Chrome browser. Only use the additional flag if you want Chrome to prepare the language pack in a disposable profile. It may download model data. No account or real conversation is needed. An unsupported pair or failed preparation is incomplete.

```bash
node sites/common-room/reading/model171.mjs "$w/model" --prepare-japanese-in-temporary-profile
```

## Public release on 20 December 2026 UTC

| Site | Published | Version | Prior version | Source recorded by host |
| --- | --- | ---: | ---: | --- |
| [cawmmunity.codes](https://cawmmunity.codes/) | 16:28:36 | 39 | 38 | `4dbafd9dcf237ade45b44f756cc0204d3fc7a3fa` |
| [cawmmunity.tech](https://cawmmunity.tech/) | 16:41:49 | 36 | 35 | `a03083d518c454d829d66dae50cba48898dee491` |

The two project records show successful publication and public access. Both domains returned HTTP 200 with `no-store` HTML and the version marker **Reading 17.1 · The Common Room · ce7a67707d · 2026-12-20**. The two workers use the same public source revision. The deployment retains the existing sign-in boundary, data bindings, post storage and migration history. Recovery would put the Journal back on version 35 first, then restore the guide to version 38, keeping all existing data and access settings.

* Ten fresh signed-out browser visits passed 172 checks. The probes used Firefox, WebKit and Chromium at five viewport sizes per site, including Japanese after a reload, the Old King, the neon frame, plain mode and the Wallet route. Seventeen public files matched the expected digests on each domain. Ten Journal profile reads were public-only and uncached. No owner controls appeared.
* Installed Chrome and Edge passed eight more visits with Japanese and Persian, including 48 resize and rotation measurements. The frame stayed three CSS pixels from each screen edge. Phone and tablet sizes are emulations. Real devices and Safari remain open.
* The public practice wallet passed 45 checks in each of three engines. After the page loaded, the harness put Chromium and Firefox offline and blocked HTTP(S) in WebKit. A separate Python reader matched every field of the exported statement. The practice history includes fictional public posts. Export it before leaving the page. Do not use it for secrets.
* Local account tests used fictional identities. Ninety same-engine and 26 cross-engine checks passed. An extra 24 checked a stalled sign-in recheck, profile masking, retry, a separate visitor and reload. The original concurrent run timed out waiting for a profile to become visible. The unchanged guard passed in series. An early test driver left canceled callbacks during cleanup. A cross-port stall completed too quickly on WebKit. The final check delays the response on the same loopback origin and verifies that the actual request reached the delay. It keeps all three profiles isolated. A signed-in test with unrelated people on real devices is still outstanding.
* Local checks covered 67 unit cases, 346 asset GETs and 346 HEADs, 478 layout assertions, 390 studio checks, 42 attachment checks, 2,088 localization assertions across 174 language and browser combinations, 153 public text checks, 54 source selection checks and 135 wallet checks. These counts describe individual assertions. They are not independent release approval or proof that uploads are risk-free.

## Repeat from a clean checkout

Use the Linux and Node setup from [the earlier build](../inputs/README.md) with LF line endings. This example used Node 24.20.0. No hosted login, database or network service is needed to create the files. The script regenerates both earlier workers first. It writes placeholders for private hosting configuration, checks both final digests and exercises the static routes. A second build checked [278 public file identifiers](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/4945beff2c1834859e620259d764b9c6258e9a4f) before reproducing the exact file manifest and both worker digests. Tracing the build and its descendants recorded no network calls. The 67 unit tests and [practice export comparison](../offline/README.md) also passed from those files. The commands below explicitly point the board test at the rebuilt pair. Do not deploy a placeholder manifest.

```bash
set -euo pipefail
umask 077
w=$(mktemp -d)
r=sites/common-room
l=sites/clear-light/preview.mjs
node "$r/reading/reproduce.mjs" "$w/run"
pair="$w/run/pair"
cmp "$pair/build.json" "$r/reading/build-171.json"
CAW_PAIR="$pair" node --test --test-concurrency=1 "$r"/*.test.mjs "$r/reading/detect.test.mjs"
```

Only the following browser tests need Python Playwright and its browsers. Run them one at a time to reduce memory pressure. A prior version with a tab still open can pass a link to either of the two newer sites. The first pairing check covers 30 transitions between versions 16.3 and 17.1. The second covers 36 transitions between versions 17 and 17.1.

```bash
python3 -I -B "$r/offline/compare.py" > "$w/independent.json"
cmp "$w/independent.json" "$r/offline/comparison.json"
for check in identity layout studio locales public_text attachments wallet_flow; do
  python3 -B "$r/tests/$check.py" "$l" "$pair" "$w/$check"
done
for check in hints pause; do
  python3 -B "$r/reading/$check.py" "$l" "$pair" "$w/$check"
done
for host in cawmmunity.codes cawmmunity.tech; do
  (cd "$w/run/reading17/input/$host" && node build-worker.mjs "$host")
done
python3 -B "$r/tests/pair.py" "$l" "$pair" "$w/older" "$w/run/reading17/input"
python3 -B "$r/reading/coexist.py" "$l" "$pair" "$w/newer" "$w/run/reading17/pair"
```

The final group makes read-only visits to the public sites. These commands expect a matching live release, use fresh profiles and never send a Journal post. The last two use Node Playwright and installed Chrome and Edge channels.

```bash
for site in codes tech; do
  python3 -B "$r/tests/public.py" "$pair/build.json" "$w/public" "$site"
done
python3 -B "$r/tests/wallet_flow.py" --public-simulation "$pair" "$w/public-wallet"
node "$r/reading/native171.mjs" "$w/windows" chrome msedge
node "$r/reading/packs171.mjs" "$w/windows" chrome msedge
```

The host still controls this alpha’s delivery and website sign-in. This release adds no privileged protocol role, account authority, relay, external translation service, private messaging, wallet connection or on-chain payment. The [open practice reader](../offline/README.md) works independently of either site. Please report which version and browser you tested, any mismatch and what you did not test. Omit private information and account data.
