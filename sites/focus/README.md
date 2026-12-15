# Journal · read loaded posts in place

Open **Focus text** on a post in the Journal or a discussion board. On a hosted page, use **Previous** and **Next** or the left and right arrow keys to read other text posts already loaded in that list. Close or press Escape to return to the button where you started. A navigation or refresh that removes the source post also closes the reader.

The reader shows the author's website handle, board, time and any photo count. Photos and reactions stay on the original cards. No further posts are fetched. Sample entries remain individual examples. The separate **Read thread** view still follows the loaded replies.

## Integration

[Build the checked website first](../immersion/README.md). Then build a fresh [Agency](../agency/README.md) preview. The command below automates the second step. It runs the existing [illustration guard](../agency/artwork.mjs) against the original distribution, the Agency copy and the final preview. It stops on a path or byte mismatch. The shared baseline contains 183 paths and 67 distinct image hashes. Unpublished originals in the registration root and user uploads are outside that inventory.

Only the two copies of `veil.js` and `veil.css` in the new preview receive the additional reading controls and styles. This covers the public Journal and its companion page in the developer distribution. The code extends the existing native dialog. No new wallet or transaction controls are added. The controls take text from the visible posts and discard it on close. The surrounding website still has its original hosting, data collection and account limitations.

The selected accent lights the border and the user's font remains available. Motion comes from a short CSS transition on entry, with no per-post rendering loop. Reduced motion, reading mode and adaptive motion remain available. The scrolling text region has a keyboard focus indicator and leaves the close control in reach.

## Reproduce locally

From the repository root on Linux with LF files, use the [original site dependencies](../immersion/README.md), Node 24, Python 3, Playwright with Chromium, and Pillow. Choose a new directory for every run.

~~~sh
set -eu
work=$(mktemp -d)
node sites/build.mjs
node sites/focus/build.mjs "$work/output"
(cd "$work/output/preview" && sha256sum --quiet -c SHA256SUMS)
python3 -B sites/focus/test.py "$work/output" "$work/evidence"
~~~

The test compares both 160-file inventories, checks the 156 untouched files, and deliberately changes one image in a disposable test copy to exercise rejection. It opens sample posts at 320, 390, 820 and 1440 pixels. At 390 and 1440 it also creates a synthetic profile on a loopback server, publishes two posts and checks navigation, literal text, keyboard focus, rapid reopening, layout, resize and no requests during reading. The test stores screenshots in the evidence folder. The service uses in-memory SQLite and local test visitors. It creates no public post or account.

To compare the original artwork framing and visible pixels, capture the original and the variant before running the inherited interaction checks.

~~~sh
python3 -B sites/immersion/baseline.py "$work"
python3 -B sites/immersion/baseline.py "$work" --variant "$work/output/preview"
python3 -B sites/immersion/test.py "$work/output/preview" "$work"
~~~

These are local website checks. They cannot verify NFT ownership, establish public availability, replace a screen-reader review or measure physical-device performance. Nothing is deployed.
