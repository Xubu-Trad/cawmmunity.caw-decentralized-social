# Journal focus and reading preferences

This optional build reads the original site distribution and writes a separate preview for each domain. It leaves both published sites, the distribution inventory, artwork, protocol gates and wallet permissions alone. It does not package a new hosted database. A standalone preview can read the existing sample posts. Hosted posts still require the original Journal service.

**Theme** opens local motion and typography preferences. Adaptive motion is quieter on narrow screens and wallet pages. Full adds a drifting field of lights. Subtle keeps only the soft ambient light behind the page. The existing chapter canvas, calendar event, portrait transitions and custom banner effects remain separate. Off suppresses motion and the opening sequence. Reduced motion and plain reading take precedence. Motion rests after a minute without interaction. The desktop and compact layouts use the current theme accent and local fonts. Settings stay in this browser on this origin. Browser storage is optional.

Use **Focus text** on a Journal entry to read its text in a native dialog. The label distinguishes samples from hosted profiles. Closing or pressing Escape returns focus. The reader copies visible text only. No media, links, private account fields or interaction controls are cloned into the dialog. Original links and reactions stay on the full post. Incomplete excerpts and image-only posts keep their original controls.

For an independent wallet page, load `veil.css` after the original style sheet and defer `veil.js`. Set `data-caw-surface="wallet"` on the body, provide `<div data-caw-preferences></div>` and define `--neon` or `--light`. The wallet integration does not attach Journal listeners or change confirmation fields.

## Reproduce offline

Start at the repository root on Linux with Node 24.20.0, Python Playwright 1.58, Chromium and Pillow. Prepare the original distribution first with the locked browser dependencies. Use new temporary directories for the variant and its evidence.

~~~sh
node sites/build.mjs
work=$(mktemp -d)
mkdir -p "$work/sites"
s=sites/immersion
python3 "$s/baseline.py" "$work/evidence"
node "$s/build.mjs" "$work/sites/dist"
(cd "$work/sites/dist" && sha256sum -c SHA256SUMS)
python3 "$s/baseline.py" "$work/evidence" --variant "$work/sites/dist"
python3 -B "$s/test.py" "$work/sites/dist" "$work/evidence"
~~~

The paired measurements compare 209 artwork paths, including source masters, artwork variants and packaged copies. They compare framing at 320, 390, 820 and 1440 pixels for all ten presets across both website entrances. Eight fixed reduced-motion screenshots report all changed regions and require pixel identity within each visible artwork rectangle. The initial whole-page comparison detected the new Quickstart code-panel border below the desktop illustration. Navigation and animation timing samples are local diagnostics and depend on machine load. The tests cannot establish physical phone performance or live service behavior.

To exercise the original tests against the preview, copy the unchanged test fixtures into the temporary location, including the image used for uploads.

~~~sh
cp sites/test-*.py sites/test-audio.mjs sites/tech-punk.webp "$work/sites/"
cp "$work/sites/dist/cawmmunity.tech/"{intro.js,hooded-crow.mp3} "$work/sites/"
cp --parents integration/local-console/registration/samples/peer-check/located.json "$work"
node "$work/sites/test-audio.mjs"
for suite in artwork motion custom-banners browser
do
  python3 "$work/sites/test-$suite.py" || exit 1
done
~~~
