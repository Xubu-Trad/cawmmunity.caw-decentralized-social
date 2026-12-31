# A complete answer box when moving by keyboard

**Local website candidate, 31 December 2026 UTC.** Both public domains still use [Reading 17.4.18](READING-17418.md). The [candidate source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/41c42b34b2d22151d605eb259f0d4f17969f5d4d/sites/common-room/first-light/question) is a local paired build. The [extended check](question/first-keyboard.mjs) below adds an optional test mode. It does not change the built sites.

On a 390 × 844 viewport in Japanese, Linux WebKit focused the optional draft but left the bottom outside the window. The empty field occupied 129.97 CSS pixels. Only 37.72 were visible. To separate timing from the code change we ran the same three-frame assertion on two local copies with the network blocked.

| Journal build | Top | Bottom | Visible height | Whole field |
| --- | ---: | ---: | ---: | --- |
| [17.4.18](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/184f5ac48a041ba8b53359d74ebba5b74f4b6c2c) | 806.28 | 936.25 | 37.72 | No |
| [17.4.19](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/41c42b34b2d22151d605eb259f0d4f17969f5d4d) | 357.28 | 487.25 | 129.97 | Yes |

The original release failed the whole-field assertion on that path. The change waits for native focus scrolling after Tab and, only if the field is clipped, adjusts it once inside the visual viewport. If the field cannot fit, its top remains accessible. A key, pointer interaction, touch movement, wheel, route change or departure cancels pending work. It does not force focus into a draft, type a response or change saving or submission.

## How to reproduce

Use the [browser and paired-build requirements](question/README.md). Run from `sites/common-room/first-light/question`. Use Node 24, the retained 17.4.14 pair as `CAW_TABLE_PAIR` and a new, initially absent output folder as `CAW_QUESTIONS`. Set `OUT` to an empty results directory. For each browser set `CAW_PLAYWRIGHT` to the Playwright package path and `CAW_BROWSER` to its executable. Use `chromium` for Edge. Do not omit the local pair argument.

```sh
node build.mjs "$CAW_TABLE_PAIR" "$CAW_QUESTIONS" 41c42b34b2d22151d605eb259f0d4f17969f5d4d 2026-12-31
node --test question.test.mjs
engine=webkit
node first-keyboard.mjs 17.4.19 "$OUT/$engine.json" "$engine" "$CAW_QUESTIONS"
CAW_PHONE_CATALOG=1 node first-keyboard.mjs 17.4.19 "$OUT/$engine-phones.json" "$engine" "$CAW_QUESTIONS"
```

For the control, use the pair built from the pinned [17.4.18 source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/184f5ac48a041ba8b53359d74ebba5b74f4b6c2c/sites/common-room/first-light/question) as `CONTROL` and run `node first-keyboard.mjs 17.4.18 "$OUT/control.json" webkit "$CONTROL"`. A failed assertion stops the run before the success report is written. Browser scrolling can differ by version and device.

The ordinary run uses both domains, at 1366 × 880 in English, 390 × 844 in Japanese, 375 × 730 in Spanish and 820 × 1180 in Persian. The additional phone-only run uses 390 × 844 for all 29 supported language settings on both layouts. The local test reads static files listed in the pair manifest, compares their digests and blocks API and sign-in routes. No participant records, clipboard, private drafts or real accounts are needed.

## Observations

16 targeted build and interaction checks passed. The local packages used 33,277,661 worker bytes for the guide and 33,412,133 for the Journal. Each public file list differed from 17.4.18 only in the two HTML entries and the social script. The 837 WebP entries per site were unchanged.

All 198 local visits passed, covering 2,574 keyboard steps. Each browser checked both sites in four size and language combinations, then each site in 29 languages at phone size. There were no attempted writes. These runs overlap at 390 × 844 in Japanese. Each used a fresh context. [Measurements](question/reading-17419-local.json) include the old control and the new comparison.

| Engine | Standard visits | Phone visits | Keyboard steps | Smallest phone clearance¹ |
| --- | ---: | ---: | ---: | ---: |
| Edge 159.0.4402.78 | 8 | 58 | 858 | 104.5 px |
| Firefox 146.0.1 | 8 | 58 | 858 | 34.4 px |
| Linux WebKit 26.0 | 8 | 58 | 858 | 356.5 px |

¹ Smallest vertical gap from the field to either viewport edge after focus settled, measured in CSS pixels on the 29-language pass. The test lets the page scroll itself, then checks the entire field. The ordinary pass also tests the narrower Spanish layout.

These checks cover keyboard navigation and viewport geometry. They cannot establish translation quality, behavior with a real iOS software keyboard, physical Safari support or any protocol result. Public recovery remains on hold under [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).
