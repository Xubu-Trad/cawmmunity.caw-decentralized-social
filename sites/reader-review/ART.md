# Reading over the illustrations

A small change to the banner shading leaves every illustration and its original crop in place. The [two rollout variants](STAGGERED.md) use identical CSS. On desktop the edge behind the heading and the caption receive extra shade. At widths below 796 CSS pixels the rule does not run.

## What we measured

The Chromium check covers all ten built-in themes, English, Japanese, Spanish and Persian, the home and guide pages and two viewport widths, 390 and 1440. It measures the solid text visible before scrolling. It reads a verified inventory, copies only the listed files to temporary storage, then changes text paint in that copy. The browser still applies the normal response policy. No screenshots are saved by this test.

The same first viewport is rendered with transparent, black and white text. The difference between the latter two identifies glyph coverage. Compare the declared opaque foreground with the underlying image under those pixels. Follow the [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) for luminance and the 4.5 and 3 thresholds. Letter edges with a change below 96 in the green channel are ignored. The lowest sample is reported without rounding before comparison. Shadows are excluded.

Five earlier desktop text runs needed a closer look. The Persian home label on the Xubu and Hunter scenes, the Japanese guide introduction on Xubu, the Spanish guide introduction on Cipher and the Japanese caption on Cipher had samples below the applicable threshold. The earlier trial that tried to inject style without changing the test copy did not produce a usable glyph sample. A run without measured text fails.

This is a diagnostic. Gradients, transparency, blending, overlaid controls, clipping, different fonts, moving art and user-selected custom artwork still require review. Check the recorded skips. A clear result cannot certify WCAG compliance, VoiceOver behavior or a real device. Inspect the text in motion and in reduced motion.

## Reading release 6

Each variant covered all ten themes across 160 first views. None of 3,870 measured text runs per variant was flagged. The lowest sampled ratio was 5.91 to 1. Some text still needs manual inspection.

Per variant, 120 views had no sample for the skip navigation and 80 had an excluded span with opacity or a filter. These counts overlap. A keyboard user can focus a skip link that was invisible in the initial capture. Check it on focus. Review the span against the actual art with motion on and off. See [other accessibility checks and limitations](../reading/QA.md).

## Reproduce

Follow [the release comparison](STAGGERED.md#reproduce-without-a-host-or-real-accounts) for the local dependencies and two builds. The measured environment used NumPy 1.21.5, Pillow 12.1.0 and the same installed fonts as the screen checks. With Playwright Chromium installed, run from the repository root.

~~~sh
python3 -B sites/reader-review/art_check.py "$work/paired/preview" "$work/paired-art.json" --require-clear
python3 -B sites/reader-review/art_check.py "$work/first/preview" "$work/first-art.json" --require-clear
~~~

Use the preview built at [#93](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/5c097ca8fe1f0904e0e502756c5bf51c17d9b8b9/sites/reader-review) as the input without `--require-clear` to inspect the previous flags. Compare visually before approving a translation or change. The `--sample` option covers only eight views and is a smoke test.
