# Reading 17.4.19 · Keep the reply box in view

31 December 2026 UTC · [Application source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/41c42b34b2d22151d605eb259f0d4f17969f5d4d/sites/common-room/first-light/question) · [Public measurements](question/reading-17419-live.json) · [Local comparison](READING-17419-CANDIDATE.md)

On both public homepages, a reader using Tab to reach the optional draft under [Who earns a like?](https://cawmmunity.tech/#question-05) can now see the whole field at the tested sizes. If the browser leaves it partly offscreen, the page makes one adjustment after focus settles. Moving on, scrolling or touching the page cancels that adjustment. The field stays optional. Copy your answer before leaving. This exercise sends nothing and stores no reply.

## Publication

| Public site | Version | Confirmed UTC | Sites revision | Worker bytes | Rollback |
| --- | ---: | --- | --- | ---: | ---: |
| [cawmmunity.codes](https://cawmmunity.codes/) | 63 | 19:26:09 | `e020a3364581bc0055b17819680256f7aab65a4e` | 33,277,661 | 62 |
| [cawmmunity.tech](https://cawmmunity.tech/) | 59 | 19:26:11 | `534f5424965bbad78d486cd65b6ea07e49d640ef` | 33,412,133 | 58 |

Both publications succeeded with public access. The guide went first. Relative to [17.4.18](READING-17418.md), the release changes two HTML entries, the social script and the generated worker for each site. All 837 WebP files per site, database bindings, migrations and access settings stayed in place. A website rollback uses the preceding version of that site and leaves Journal data in place. There is no blockchain deployment, account signing or payment activation.

## Public checks

Each run used a fresh signed-out browser on the real HTTPS domains. Writes were blocked. Translations are preliminary. Browser sizes are simulated.

| Browser | Home and direct links | Guest table and entry routes | Across sites | Keyboard stops | Touch visits |
| --- | ---: | ---: | ---: | ---: | ---: |
| Edge 159.0.4402.78 | 16 | 8 | 3 | 104 | 4 |
| Firefox 146.0.1 | 16 | 8 | 3 | 104 | Not run |
| Linux WebKit 26.0 | 16 | 8 | 3 | 104 | 4 |

* **72 site visits** covered a fresh start, shared links, game controls, the optional guest chat on this device and guide notices. Nine further journeys carried the chosen language to the guide and back to the Journal.
* **24 keyboard visits** covered English at 1366 × 880, Japanese at 390 × 844, Spanish at 375 × 730 and Persian at 820 × 1180. Each completed all 13 keyboard stops and returned from the draft. In the Japanese WebKit Journal test the live field ran from 357.28 to 487.25 CSS pixels. All 129.97 pixels were visible. The local 17.4.18 control showed only 37.72.
* **Eight touch visits** exercised language confirmation, the direct link, opening, focusing and closing the editor in Japanese at 390 × 844 and English at 412 × 915. An initial WebKit setup check failed on `navigator.maxTouchPoints` reporting zero. The [event test](question/first-touch.mjs) counted five browser-generated trusted touch events per visit and checked the resulting screen states in each engine. Physical phones, Safari, the system keyboard, signed-in accounts and live member chat remain unverified in this run.
* **The strict whole-page check flagged both domains.** Main text, section order, stylesheet, application script and peer redirects matched. In a separate check, removing a single inline challenge script outside the main element from the received bytes reproduced the package hash on each site. This comparison does not authenticate that script. The strict checker still reports the difference.

## Reproduce the public observations

Use the [browser prerequisites](question/README.md), the [local build instructions](READING-17419-CANDIDATE.md) and the [release hashes](question/front-pages.json). Use a fresh output directory for each browser. Run from the question directory. These checks apply while 17.4.19 is public. Check the revision before interpreting a mismatch. The strict comparison sets status 2 if HTML differs outside the main element.

```sh
node review-home.mjs
engine=chromium
node browser.mjs "$CAW_QUESTIONS" "$OUT/home" public "$engine"
node ../table/browser.mjs "$CAW_QUESTIONS" "$OUT/table" public "$engine"
node cross-entrance.mjs "$CAW_QUESTIONS" "$OUT/link" public "$engine"
node first-keyboard.mjs 17.4.19 "$OUT/keys.json" "$engine"
node first-touch.mjs "$engine" "$OUT/touch.json"
```

Use the Edge executable for `chromium`. Repeat with `webkit` and `firefox` and their matching browser executables. Skip the touch command for Firefox.

The [independent recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is unchanged. The site checks provide no evidence of archive custody, witness independence or an authenticated starting checkpoint. All 14 trial decisions stay open.
