# Read the recovered Journal offline

## What is missing from your copy?

Open **Check saved references**. Paste up to 32 complete `caw1` references, one per line. Compare the program, block and post together. Repeated lines count once. A changed segment fails the match. An invalid line cancels the entire check. The page clears the input on submission and lists line numbers without echoing the links. Use Clear to start over. This comparison makes no request to a provider.

A miss means this particular local selection cannot establish that reference. You may have opened a different name, a different history or only an earlier prefix. It does **not** establish deletion. A picture missing from several posts counts once per digest. A missing reply parent and an unchecked link have separate counts. Keep the original writer, the holder when the action happened, the recipient and the last proved holder separate when reporting a result.

For the [14-block picture exercise](PHOTOS.md), remove a picture only from a disposable copy. Try one present reference twice, one from a different post and one with a changed last digit. Check the displayed counts in English and Japanese. Repeat with the [held intervals](INTERVALS.md) and with only the earlier files in the [interruption exercise](PAST.md). Never upload saved references, personal pages or clipboard contents to a public issue.

~~~bash
node --test reading-gaps.test.mjs
# On Linux with the pinned Playwright engines, only synthetic inputs
unshare -rn bash -ec 'ip link set lo up; exec python3 -B past-browser.py'
~~~

[Returning after an absence](RECOGNITION.md) · Compare trial block times, follow a returning address through separate holding periods and check a spelling locally. The browser steps below now also check those controls.

[Check five storage points across disjoint archives](INTERVALS.md). Follow one post through two transfers, the reCAW that paid the second holder and the recovery by a third. No Go or wallet is needed for this invented offline example.

[Recover a 14-block Journal without Go](PHOTOS.md). Compare two different encodings, a missing photo and a damaged first copy. A reserve restores one picture. The other stays unavailable. This is an invented offline practice run.

[Lost the reader machine?](REPLACEMENT.md) An optional private check can rebuild both recorded results from the original responses and small separately held values. The ordinary solo reader remains available without a witness.

**Missing recent records?** An [explicit earlier view](PAST.md) can read a complete older archive under a later observer record. It leaves current ownership and balance unknown and returns a distinct incomplete status. It never runs as a fallback.

[Recover from the original six files](TWO-PROOFS.md) if both heights were retained. A terminal-only seal cannot replace either storage proof.

Which wallet wrote this, who received a later credit, and who holds the name now? You can now inspect the evidence without running the original app. The selected public history becomes **one local HTML file**. It contains account activity and identifiers. Treat it like a private statement. The page has no publishing, wallet or messaging control. Neither the page nor a screenshot can prove its own authenticity. Regenerate from separately pinned records if in doubt.

## What fails together and what can fail separately

| I removed or changed | What the reader did |
| --- | --- |
| A block, a nonempty receipt group or a required terminal proof after a successful read | Refused the next read with an empty new output directory. Restoring the original file reproduced the identical page. |
| Name absent from that history | Refused the read. No partial result, balance or name in the diagnostic. |
| Signed blocks in linked mode | Stopped. A five-file receipt cannot open the linked record. The separately chosen five-file mode says the payer is unknown. |
| A saved reference from another publication block | Showed that the reference was unavailable. Did not substitute a matching title, spelling, body or post ID. |
| A reply with no verified earlier transaction | Kept the full reference in the body. Without signed bodies the link stays unchecked. With bodies, missing, later and self references stay detached. |
| A missing photograph | Kept the text and showed the expected SHA-256 locally. A matching JPEG opened only after a manual file choice. Changed bytes, oversized files and SVG were refused. |

The page includes the selected account's published posts, incoming and outgoing public actions, touched publications and name transfers. A verified earlier parent can also appear. The text filter searches this view only. To try a saved pointer, copy the exact value under **View reference** into the search box. Its identity includes program binding, publication block and post ID. The separate reply format uses the earlier transaction hash. A printed transaction label cannot create a thread.

A transfer does not rewrite an old author or past payment. Grouped network fees belong to native payers, not automatically to the actor. The direct credit goes to a name, whose holder can change. Pending earnings are already included in credit. Lifetime amounts are historical totals. Never add these fields again. **The names and balances in this exercise are local and disposable.**

## Reproduce on invented data

Use the [linked reader setup](ASSOCIATED.md#repeat-without-a-wallet), including the tools directory, and the [locked Python dependencies](../eels). Run from this directory on Linux. Keep the source, tool path and Python environment independent of the data provider. Use a fresh private working directory. In the shell below **EELS** points at the checked-out execution specs root containing src and **PY** at your provisioned Python executable. The example needs no held archive, RPC, wallet, extension or network. Only mock localhost listeners run during collection.

~~~bash
set -euo pipefail
umask 077
localdir=$(mktemp -d)
mkdir -m 700 "$localdir/pages"
unshare -rn node --test reading-model.test.mjs
PYTHONPATH="$EELS/src" unshare -rn "$PY" -B invented.py "$localdir/original"
diff -r example "$localdir/original"
PYTHONPATH="$EELS/src" unshare -rn "$PY" -B invented.py "$localdir/pictures" --reading
unshare -rn bash -ec 'ip link set lo up; exec node "$@"' demo reading-drill.mjs invented \
  "$localdir/pictures" "$tools/ordinary" "$tools/outside" "$localdir/pages"
# With Python Playwright and both browsers already installed
unshare -rn bash -ec 'ip link set lo up; exec python3 -B "$@"' demo reading-browser.py "$localdir/pages"
~~~

The generator supplies a new **14-block invented example**. It includes 21 receipts, two names, three posts, a transfer, two photo references, an unchecked reply pointer and a publication under the next owner. Its transaction commitments are placeholders. The private practices used actual retained signed packets under different marked headers. Never combine them. The original example was regenerated and compared byte for byte. Open the generated **mist.html** and **fern.html** in a clean local browser to compare the two invented viewpoints. Never run the browser test on a file handed to you by a provider.

With your own retained inputs from [the two reconstructed controls](ASSOCIATED.md), compare only the aggregates. The signed histories have text posts. The photo test was a separate invented exercise.

~~~bash
unshare -rn bash -ec 'ip link set lo up; exec node "$@"' demo reading-drill.mjs linked \
  "$tools" "$DERIVED" "$FIRST" "$SECOND" "$tools/ordinary" "$tools/outside" | cmp - reading-linked.local.json
~~~

## Read your own archive without sending the name

Use only a compatible disposable trial. Complete the [separate reference and five-file checks](range.md) or [linked checks](ASSOCIATED.md) first. Always recheck the original receipt digest out of band. Disconnect your machine. Keep trusted tools separate. Provide **CHOICE** as a canonical lowercase local spelling followed by a newline in a private 0600 file, outside all archive directories. Pass it only by standard input. No spelling is required to collect an archive. Never paste a signing secret. Pick one of the following commands with a fresh private **OUT** folder.

~~~bash
base=("$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$ARCHIVE")
mkdir -m 700 "$OUT"
# For the original five-file receipt
unshare -rn python3 -I -B range-room.py page "${base[@]}" "$RECEIPT" "$OUT" < "$CHOICE"
# Or for the linked receipt, with side as defined in ASSOCIATED.md
# unshare -rn python3 -I -B range-room.py linked-page "${base[@]}" "$RECEIPT" "$OUT" "${side[@]}" < "$CHOICE"
~~~

Only after rechecking the whole archive, outside reference, report and receipt does the isolated reader use the spelling to write **private.html**. A file already opened before later damage is still an old snapshot. There is no background invalidation. Reopen and compare with the original seal. Use an offline browser profile with sync and extensions disabled. The file is not encrypted. Do not post it or send it to the witness.

The [model](reading-model.mjs) reuses the app's reply and image conventions. The [renderer](reading.mjs) puts a bounded data record in an inert template and only trusted code and CSS under matching content hashes. The [client](reading-client.mjs) uses text nodes, no remote links, and no persistent browser storage. The local JPEG check applies the app's 400 KiB limit, single-scan structure, dimension checks, exact digest and browser decode. Changing display filters detaches any manually selected image. Availability of an independently retained image is still a separate requirement.

## Evidence boundary

On 26 December the two local station processes reproduced identical HTML on the 14-block practice and on **each** [170-block marked reconstruction](reading-linked.local.json). On the larger controls the first post had two credits to a different holder from its writer. On the small control the payment came before transfer. Three separate history losses and an absent selection produced no new page. Five model tests checked order, attribution, missing references and inert text.

Chromium 145 and Linux WebKit 26.0 ran the invented pages at 390, 820 and 1440 px, including English and preliminary Japanese, file selection, damaged images, reference lookup, keyboard input and a viewport change. Playwright's simulated offline mode stopped even local file navigation in WebKit. The repeat kept the operating system network isolated and blocked HTTP separately. A first interception pattern was invalid and was corrected. These are engine and viewport tests, not a physical iPhone or Safari run.

**Still open.** A separately operated archive, pre-outage custody, independent reference, actual observed cutoff, missing-media test on that operator's retained history, current checkpoint trust and external repetition. A matched page does not prove any of these. Report only broad coverage and the first discrepancy in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Keep individual records offline.
