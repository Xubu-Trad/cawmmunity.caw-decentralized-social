# Reading 11 · The King’s Atlas

[Public Journal](https://cawmmunity.tech/) · [Developer guide](https://cawmmunity.codes/) · [Deployed source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/61ad4996f1625e5fe4a9180be957294984920778/sites/crystal-seal)

## Live release of December 16

The Journal and guide share the new illustrated opening. Use **Explore** on the CAW seal to reach the destinations. Language, Theme and Plain remain in the header. The default gilt border uses the orb and interlacing from a Salvator Mundi interpretation. The picker also offers alternative frames and a borderless view.

Choose **The Old King** to see the new scenes. There are 48 distinct illustrations across the two sites, including 29 topics, five groups, the main Boards illustration, six Journal sections, six guide sections and the shared change log. The route list and image hashes are in [paintings.json](paintings.json). These are original interpretations for the current routes. Comparison with the requested external art register remains open. The other ten presets and custom artwork are preserved.

| Public site | Published version | Previous site code |
| --- | --- | --- |
| cawmmunity.codes | 30 | 29 |
| cawmmunity.tech | 27 | 26 |

Both sites displayed Reading 11 at source `61ad4996f1`. Signed-out checks covered Chromium, Firefox and WebKit at widths 320, 390 and 1440. All 18 home and navigation combinations passed. At 390 and 1440, all six browser and width combinations opened all 48 Old King scenes and exercised the Lantern Green social panels. All 44 site, width and preset combinations retained the theme across sites. A separate Edge run covered all 29 languages on both sites at the two larger widths. The phone checks use mobile viewports. Physical devices, Safari and native-speaker approval are separate reviews.

## Reproduce the site build

Build both sites from the **paired** Reading 7 Lantern Green output at `e01957bcea65713a752452e5475f59dcb17bf183`. For an exact reproduction, check out the deployed source linked above first. Supply a new output path and a full source revision. For a local trial the third argument can be `preview`.

```sh
node sites/crystal-seal/build.mjs "$reading7" "$out" "$(git rev-parse HEAD)"
CHECK_LOCAL=1 WIDTHS="320 390 1440" python3 -B sites/crystal-seal/check.py "$out/preview" "$evidence" chromium webkit firefox
```

Use Node 24 and Python with Playwright and the selected browsers installed. Omit `CHECK_LOCAL` for signed-out HTTPS checks against the two domains. Supply a fresh evidence directory each time. Browser emulation does not certify a physical iPhone.

The first screen keeps the original scene artwork. A native disclosure on the illustration opens the destinations. Escape, a second press, outside interaction and destination navigation dismiss it. Plain reading and reduced-motion preferences take precedence over ornament. The frame choice is local to this browser. The Lantern Green social surfaces and public Whispers notice remain in place. Non-English text is preliminary.

The build verifies the paired inventory, scripts, database bindings and final embedded assets. It never publishes, modifies the database or requests a wallet. Keep both existing projects, access policies and the Journal binding when deploying. Roll back with the previous release of each Worker and its matching assets, retaining the current data.

## Language checks

All 29 interface languages use the local picker on both domains. English is the source. The other 28 are drafts, including the 25 additional catalogs here. No translation is evidence of native-speaker, financial or privacy approval. Public writing stays in its original language unless a reader deliberately uses the existing local translation feature.

Run the browser command above a second time with `ALL_LANGUAGES=1` and a different evidence path. This exercises the native-language picker, direction, language flag, responsive controls, saved choice and return to English. Arabic, Persian, Hebrew and Urdu use right-to-left layout. The language link to the other site uses a fragment.

Keep 707 keys per catalog, preserve interpolation names and protocol quantities, and review changes in context. The built-in check includes equivalent localized units for the 32-megapixel limit. The four original catalogs are inherited from Reading 7 with labels from `labels.json`. Never insert participant text as HTML or send it to a translation endpoint.

## Illustration checks

Run [artwork.py](artwork.py) with the same output tree. Each run uses a new evidence folder. Keep `CHECK_LOCAL` unset to exercise the public URLs over HTTPS.

```sh
WIDTHS="390 1440" python3 -B sites/crystal-seal/artwork.py "$out/preview" "$art_checks" chromium webkit firefox
```

Check the live version before comparing evidence. The scenes are lazy-loaded, with keyboard dismissal and focus return in the expanded view. Plain reading hides the extra illustrations. Confirm the existing public disclosure when reading Whispers. Private messages remain a non-transmitting preview. No site release enables financial actions or deploys a protocol.
