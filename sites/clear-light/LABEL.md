# Keep the Japanese change link legible on Vale

[ahdmesh isolated the original failure](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/95#issuecomment-7877597217) to the first desktop width. Their comparison was on Reading 16. This separate check uses the exact two [Reading 16.1](ARRIVAL-HOSTED.md) Workers served on loopback. The guard checks both sides of the layout boundary before accepting either page. The localized shading remains in place. No art files are involved in this change.

## Reproduce

Prepare the [local release inputs](README.md#local-reproduction). Run from the repository root with Node 24, Python Playwright, NumPy, Pillow and the three installed browser engines. Choose a fresh report path. Python assertions must be enabled.

~~~sh
s=sites/clear-light
node "$s/build.mjs" base15 original 269598db3915c4a3ae12e79e2d8f4f32befe12cc
node "$s/build.mjs" original arrival 49e7332144fea980f93c2a1ed4c06ce95894c1fc --arrival
python3 "$s/label.py" arrival label-161.json
~~~

The default run checks both sites and all three engines. Supplying an engine name after the output path limits the run. For each width it verifies the release stamp, stylesheet, loaded illustration, Japanese selection, visible text 変更点 and the glyph samples from [ink.py](ink.py). Missing, skipped or low-contrast samples fail the check. It also checks that the frame surrounds the viewport and the page fits horizontally. The localized shade must be present at 801 px and absent at 800 px.

## Lowest sampled contrast at each width

| Browser | Journal site 800 | Journal site 801 | Guide 800 | Guide 801 |
| --- | ---: | ---: | ---: | ---: |
| Chromium | 16.70 | 8.08 | 16.70 | 9.43 |
| WebKit | 16.70 | 8.05 | 16.70 | 10.07 |
| Firefox | 16.70 | 8.07 | 16.70 | 10.07 |

[All 12 local measurements](evidence/label-161.json) cleared the 4.5 limit. Each frame edge was within 5 px of the display edge after rounding. These are measurements of one specific Japanese label with reduced motion. They do not establish site-wide contrast, translation accuracy, hardware Safari behavior or a separate review of this edition by ahdmesh. Rendering and installed fonts can change exact results.
