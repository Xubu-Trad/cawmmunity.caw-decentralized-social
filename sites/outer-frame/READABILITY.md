# Additional checks requested in [review 95](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/95#issuecomment-7799279408)

These results concern the **Reading 14** pair at [148703b922](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/148703b922ededec378366c3839ecdc76b05b77a). The earlier PR and the later screen frame each have their own evidence. The measured header and contrast results below apply to these two worker hashes only.

At 390 CSS pixels with the root font set to 32 px, 48 of 48 [measurements](evidence/type14.json) passed. The browser engines were Chromium, WebKit and Firefox. The test used both sites, illustrated and reading modes, and Japanese, Spanish, Persian and English. Both Japanese and Spanish kept the community page and header at 390 px. A programmatic root font change does not emulate all settings on a real phone.

The [contrast sample](evidence/contrast14.partial.json) stopped on a language-selector timeout after saving 392 of 576 planned views. The aggregate below retains every saved view. Measurements cover opaque solid text with at least 96 levels of glyph coverage. The program skips effects and non-solid paint. A flag calls for inspection of the background underneath the text. No flags is not an accessibility certification.

| Website | Width | Saved views | Views flagged | Text runs flagged |
| --- | ---: | ---: | ---: | ---: |
| Community | 390 | 48 | 0 | 0 |
| Community | 795 | 48 | 0 | 0 |
| Community | 796 | 48 | 0 | 0 |
| Community | 1024 | 48 | 45 | 122 |
| Community | 1440 | 48 | 18 | 43 |
| Community | 1920 | 48 | 6 | 6 |
| Guide | 390 | 48 | 0 | 0 |
| Guide | 795 | 48 | 0 | 0 |
| Guide | 796 | 8 | 0 | 0 |

The highest concentration was on the community homepage where text crosses into the brighter half of the illustration. Keep the 795/796 boundary and the 1024, 1440 and 1920 samples. At the latter widths, inspect the test-status line, introduction, guest note and secondary action in particular. Remaining guide views and physical accessibility are open.

Run in this directory with Node 24, Python, NumPy, Pillow, Playwright and the browser binaries. Provide the paired Reading 14 folder and new output paths. The test worker is limited to loopback and its temporary fixture data. The normal report preserves skipped spans and full precision. The compact public summary retains the observed flags with rounded ratios and no user data.

```sh
python3 ink.py "$READING14" large.json --large
python3 ink.py "$READING14" colors.json --require-clear
```

An incomplete report must never be merged with a clean run as if the two were a single pass. The second command is expected to fail if it detects any flags.
