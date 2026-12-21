# Reading 17.3 · Night Gallery

[Live websites, release revisions, rollback points and test results](results/README.md)

Open **Theme** to switch illustrations. The 12 existing illustrated presets are still one click away. **More themes** adds Red Herring, Midnight Arcade, Last Train, Lunar Relay and Low Tide above the 12 solid canvases. The five new themes use a woodcut mystery, a pixel arcade, a sunlit rail journey, a retro space programme and a monochrome fishing village. The photographic scenes are generated illustrations.

## What changes on the two sites

White Hat, Gilgamesh, The Old King, Enkidu, both Hunter's Dreams and Cyberpunk have new home, Journal, Boards and guide art. The other five existing themes retain their original entrances. The new category and chapter art extends to all 17 presets. There are 48 unique illustrations per theme.

| Surface | Locations per theme |
| --- | ---: |
| Public and guide homepages, Journal cover and Boards cover | 4 |
| Board topics and chapter headings | 29 + 5 |
| Companion page links | 2 |
| Journal following, threads, profile, post, general, samples, individual thread and receiver | 8 |

The same destination keeps its art when it is previewed, enlarged, translated or revisited. Different people and posts within one route share its illustration. This is a finite set of route illustrations. Both sites carry the same public library for paired navigation. User-supplied artwork remains local and can override a preset.

Click or tap the picture to bring the scene to life. The enlarged reading view is available from the corner arrow and chapter controls, including from a keyboard. Escape returns to the discussion. Motion uses the existing canvas on the visible stage. Specks of light, rising petals, the red thread and other effects respond to interaction. The motion control, reduced motion and plain modes are respected. There are no third-party art requests, new tracking scripts, file permissions or media uploads. No protocol functionality is enabled. Journal content and Whispers are public. The wallet stays a simulation.

## Reproduction

Use a clean Linux checkout, LF line endings and the [existing public build setup](../inputs/README.md). Use Node 24, ffmpeg with WebP and Python Playwright with the three browser engines. Use the released source revision when reproducing exact bytes. Subsequent evidence commits have different identifiers. Local builds use the [transport reproducer](../transport/README.md) with placeholder hosting metadata. Never deploy these placeholders.

```bash
set -eu
umask 077
w=$(mktemp -d)
r=sites/common-room
g="$r/lanterns"
revision=54cef3a836741f0147a3e4913348fc06e13038d3
node "$r/transport/reproduce.mjs" "$w/before"
export CAW_PAIR="$w/pair"
node "$g/build.mjs" "$w/before/pair" "$CAW_PAIR" "$revision"
node "$g/verify-art.mjs" "$CAW_PAIR/cawmmunity.tech/public"
node --test "$r/practice.test.mjs" "$r/topics.test.mjs"
python3 -B "$g/journey.py" "$CAW_PAIR" "$w/desktop-and-touch" local full
for exercise in identity attachments wallet_flow locales; do
  python3 -B "$r/tests/$exercise.py" sites/clear-light/preview.mjs "$CAW_PAIR" "$w/$exercise"
done
```

The catalogue rejects reusing a banner path. The two workers are reopened and compared with the input assets. The image test rejects identical encoded content or decoded RGB pixels and lists the closest thumbnails for visual review. That test cannot decide artistic similarity. The full local browser walk checks all theme entrances and exercises the 29 Board topics in every theme in WebKit and Chromium. Firefox covers the desktop interaction sequence. The signed-out checks use `codes` or `tech` instead of `local full`, with a fresh output path for each. They require the exact version on the public site and do not enter credentials or send posts. Emulation does not replace a physical device review.

## Review boundary

[The builder](build.mjs) checks the previous HSTS worker and the Journal API pins. It attaches local CSS, updates the picture selection, accessibility text and motion scripts, and replaces the obsolete image sheets in the output. The previous originals remain in Git history. The same application logic handles access, posting, storage, conversations and the practice ledger. The public hosting metadata, isolated test identities, operator storage and any real user data are outside these build inputs.
