# Read a conversation by lantern light

This optional build adds **Read thread** to the [Journal preview](../immersion/README.md). Open `#journal/thread` for the scripted sample or open a hosted post with at least one loaded direct reply. Previous and Next move the highlight along the thread. Close or Escape returns focus. The panel reads text already on screen. It makes no requests, imports no markup, saves no post data and distinguishes fictional conversations from hosted site profiles. Paging, photos, nested branches and reactions remain on the original posts. No ownership, fee, wallet or deployment behavior changes.

Both sites use small fields of light at the viewport edges in place of the moving full-window textures. Adaptive motion on small screens keeps the edge lighting still. The existing pause, plain reading and reduced-motion controls remain in charge. Artwork, fonts and animation scripts are copied intact. Nothing is published by this build.

## Reproduce

Use the original [installation and build instructions](../immersion/README.md) with Node 24.20.0, Python Playwright 1.58, Chromium and Pillow. Run from the repository root on Linux. Keep a copy of the baseline before measuring any variants.

~~~sh
set -eu
out=$(mktemp -d)
s=sites/lantern
node sites/build.mjs
python3 -B sites/immersion/baseline.py "$out"
node "$s/build.mjs" "$out/run"
(cd "$out/run/preview" && sha256sum -c SHA256SUMS)
python3 "$s/measure.py" "$out/run/previous" "$out/previous.json"
python3 "$s/measure.py" "$out/run/preview" "$out/preview.json"
python3 -B sites/immersion/baseline.py "$out" --variant "$out/run/preview"
python3 -B sites/immersion/test.py "$out/run/preview" "$out"
~~~

The original four-width comparison checks ten presets on both domains. Its eight screenshot checks compare visible artwork regions. The timing probe records 60 animation frame intervals per surface and width after warmup. Compare a few paired runs on the same machine in both orders. These are browser callback intervals under local load. They cannot establish a display refresh rate or predict physical device performance.

For the Journal checks, use a disposable copy of the original local test host. It uses in-memory SQLite with synthetic visitors. The static distribution contains neither that server nor a shared database.

~~~sh
work=$(mktemp -d)
mkdir -p "$work/sites"
cp -r "$out/run/preview" "$work/sites/dist"
cp -r sites/drizzle sites/{test-host.mjs,build-worker.mjs,flock-api.mjs,test-*.py,test-audio.mjs,tech-hunter.webp,tech-punk.webp,codes-punk.webp,codes-dream.webp} "$work/sites/"
cp "$work/sites/dist/cawmmunity.tech/"{intro.js,hooded-crow.mp3} "$work/sites/"
cp --parents integration/local-console/registration/samples/peer-check/located.json "$work"
python3 -B "$s/test.py" "$work/sites" "$out"
node "$work/sites/test-audio.mjs"
for suite in artwork motion custom-banners browser flock-browser
do
  python3 -B "$work/sites/test-$suite.py"
done
~~~

The new suite checks sample conversations at 320, 390, 820 and 1440 pixels. It also checks profile creation, a post, a reply with literal markup and the hosted text dialog on mobile and desktop layouts. The preview does not establish public availability or replace an independent accessibility review.
