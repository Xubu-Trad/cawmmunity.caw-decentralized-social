# The Hunter’s Feed

The social surface uses Lantern Green by default. This is a standing design requirement for Community.CAW. Keep this treatment on posts, replies, profile histories, reCAWs, thread readers, editors and previews unless the owner requests a change. Keep the compact header, CAW seal and original paintings. All eleven presets, custom artwork, language selection and accessibility settings remain independent. **Theme → Panel color** switches between Lantern Green and the chosen theme accent. High-contrast and light reading choices still take priority.

## December 13 reference

At 1440 × 900 the reference has a 786 × 360 centered panel, a 720 × 128 inner card and a 44 × 52 close button. Retain the 32 px gutters, 12 px radius, thin #39FF77 edge, dark translucent emerald, soft exterior glow, white text, spaced green label, divider and dim blurred backdrop. Motion is a short elevation on entry. A long discussion scrolls internally. Smaller screens adapt the gutters and respect safe areas. Keep the close button and applicable navigation reachable. Preserve focus, draft, route and feed scroll when closing.

The supplied 1440 reference has SHA-256 `99d5e6806cf2f20c0bc7f7abd20a7d05e24fa2c41ca4369b42997935a33c9f72`. The original prototype ZIP and original mobile capture were unavailable during this restoration. The four files in `sites/focus` and `sites/immersion` examined at `ec3ffdc505` had carried through unchanged. The narrower asymmetric reader, separate text-only expansion paths and theme-dependent accents did not reproduce that reference. This final stage keeps the existing reading controls and replaces the competing readers in the delivered pages. It appends the surface styles to the last stylesheet. The old files remain as historical inputs.

## Interaction and boundaries

- Expand is an explicit control. Reading, selecting, translating, opening photos and using inline controls work without expanding. The dialog moves the actual article or editor and returns it to its original place. No cloned forms or competing post models. Use Previous, Next, arrow keys, Escape or Close. The ellipsis reveals actions.
- Signed-in posts, replies and images use the existing Journal handler. Text previews can show a post, shared post or notification. These formats do not publish or deliver notifications. Signed-out drafts stay in page memory. Closing preserves them. Reloading, leaving the page or signing in can discard them.
- Whispers is public. The **Message preview** contains a fictional sample and an in-memory scratchpad with no recipient, transport, account access or encryption. Use sample text. No private messaging is enabled. No new access, payment, protocol or wallet code belongs here.
- Reading 7 offers English and preliminary Japanese, Persian and Spanish. Preserve the draft markers, separate translation of interface and user text, bidirectional isolation, and direction-aware navigation. The Arabic surface strings are preparation for an Arabic catalog. They do not advertise a full Arabic site.
- The guide shares the display preference and information panels. It links to the actual public Journal. Do not fork the Journal database or attempt to copy user records into the guide.

## Build the host sources

Use a clean checkout with LF line endings, Node 24.20.0 and the [Reading build environment](../reading/README.md). Use a new external output directory. The immutable paired Reading 7 baseline has a fixed revision for its internal stamp. The final stamp uses the actual revision containing this stage. No credentials or remote host operations occur here.

```sh
set -eu
r=$(mktemp -d)
rev=$(git rev-parse HEAD)
test -z "$(git status --porcelain -- sites)"
node sites/build.mjs
bash sites/reading/rebuild.sh "$r/base"
node sites/wayfinding/build.mjs paired "$r/base/preview" "$r/paired" 3b049b7f563d899df475da7af30c4c188149f9a1
node sites/lantern-green/build.mjs "$r/paired" "$r/green" "$rev"
```

The builder rejects a different parent release, changed parent assets, mismatched catalog keys, unexpected deltas, late stylesheets, altered host builders, API or migrations. It checks every delivered asset against both final workers. Compare the two independent output inventories and worker digests before publishing. Keep access, database binding and both existing migrations. Apply the [Journal recovery procedure](../reader-review/RESTORE.md). Deploy the compatible guide before the Journal and confirm the language-aware return links.

## Touch and keyboard behavior

Center the surface on the safe part of the visual viewport. When details change its height, settle the new layout before the next tap. Closing must take a single tap after opening the actions. Keep the close control and paging buttons outside the scrollable reading pane. Test this on a 320 px phone with a long thread as well as a 390 px phone with a short post. Visual inspection alone missed the WebKit tap failure. Keep the original tap sequence in the regression suite.

## Regressions

Use the existing Playwright setup and the [pinned axe script](../reader-review/README.md) in `CAW_AXE`. The optional `CAW_CHROMIUM_BIN`, `CAW_WEBKIT_BIN` and `CAW_FIREFOX_BIN` point at the corresponding browser executables. Save captures outside Git. No test identities or test writes touch a public site.

```sh
d=sites/lantern-green
python3 -B "$d/flows.py" "$r/green" "$r/flows" --widths 390,1440,320,820 --browsers chromium,webkit,firefox --capture
python3 -B "$d/themes.py" "$r/green" "$r/themes" --widths 390,1440 --capture
```

The suite checks real rendered rectangles and return coordinates, backdrop, border color, glow, selected text, photo viewer, thread and reply, retry, upload, editor identity, failed send, draft handling, narrow screens, right-to-left content and all presets. It runs the packaged handler against disposable SQLite. Browser automation cannot certify physical iPhone or Mac Safari, VoiceOver, the on-screen keyboard, translation quality, production data recovery or protocol acceptance. Record those observations separately.
