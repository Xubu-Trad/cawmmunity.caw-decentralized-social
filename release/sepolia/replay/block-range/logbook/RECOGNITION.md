# Can I recognize my own history when I return?

A person may remember a name and a date without recognizing an address. The local reader can now put block times, the writer, the address paid at the time and the holder at the last checked block side by side. Returning to the same address creates a new holding period. No spelling, password or key is required to collect the ordinary archive.

## What another operator observed

[ahdmesh, 26 December](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8092416884) tested `42103025faeeb345377b9dcba434e4097e81e950` with a separate history they created on Geth 1.14.13, Cancun, archive mode. They reported recovering the records they checked after stopping and deleting their local source. Their 36 blocks covered three names, three posts, four transfers and one failed transaction. They opened the pages in Chromium in English and Japanese at 390 and 1440 pixels. Eight changes failed under the original reference, including an intact older copy. The older copy worked with its own reference.

Their report motivated this change. They moved the reference, archive and seal together. They did not test this new revision or the isolated room wrapper. [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8093304858) separately ran 246 logbook checks on `0b45a26da17cc552285779f1249e092f2ca8e36b`. Neither report establishes separate pre-outage custody, an authenticated origin or an independently witnessed loss.

For the local trial, use a history compatible with the [ordinary profile](range.md). ahdmesh also reported repeated block times and explicit zero storage entries while trying Anvil 1.5.1. The reader requires increasing times, and the strict storage checks distinguish absent paths from a present zero. Preserve a rejected capture unchanged and report the client, version and first stop. Do not rewrite times, delete entries or switch policies just to obtain a match.

## Reading a held copy

1. Start with your own [five files, receipt, previously held digest and outside reference](range.md). Keep them and the complete account book private. A successful comparison can describe a stale chain if the reference is stale.
2. Follow the [private reading instructions](READING.md) with the source offline. Selection happens locally after the whole book has been checked. UTC is the initial display. The time switch changes presentation only. Times come from the checked block headers. A local trial clock may bear little relation to when a person typed something. An out-of-calendar value stays in block seconds.
3. The optional spelling check compares 1–64 lowercase ASCII letters or digits to the selected ID using the existing reference implementation. Type on an isolated machine. The page makes no lookup, writes no spelling to storage and forgets the field on hide or page exit. A recognized spelling is visible while open. Browser extensions, keyboard services, screenshots and device memory are outside that guarantee. A public ID can be guessed from a short name. Knowing it gives no right to spend.
4. Compare the full addresses. Page-specific numbers help follow an address through the changes. They say nothing about the identity of a person, even across two pages. The writer, the account credited then, its current holder and a network payer can all differ. Only the associated transaction path can supply the latter.
5. Try a missing photo, an unrelated local photo and an absent reference. Read the text independently. Never treat an unresolved reference as a verified parent. See [two incomplete copies](JOINT.md) and [a replacement station](MIXED-RETURN.md). A past-only reading cannot tell you the current holder, balance or newest posts.

## Where did the ordinary reader stop?

Use this optional comparison in a trusted isolated Linux checkout with Node 24. Use only the five-file local range profile, a private working directory and the original inputs. RETAINED_FILE is a separate file holding the original receipt's 64 lowercase SHA-256 hex characters saved **before** the outage. Do not calculate it from what you just received.

```sh
cd release/sepolia/replay/block-range/logbook
unshare -rn node range-diagnose.mjs "$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$ARCHIVE" "$RECEIPT" "$RETAINED_FILE"
```

Exit 2 means incomplete. A match exits 0 and still grants nothing. This command accepts no selector and writes no receipt, reading, replacement or progress file. It uses the same reconstruction code as the ordinary reader. It never diagnoses a signed-body claim, a linked pair or a two-height archive. It reports the first interrupted step, which can have several causes. A missing file can stop earlier than a missing row. Local isolation and a receipt digest cannot prove who held the inputs or when.

| Step | Check privately |
| --- | --- |
| INDEPENDENT_INPUTS, RETAINED_RECEIPT | Offline environment, original planned inputs, receipt and its separate digest |
| ORDINARY_FILES, CHAIN_PROFILE | Five regular files and the intended trial profile |
| BLOCK_COVERAGE, HEADER_FORMAT, BLOCK_TIME, HEADER_LINKS | One block per height, header encoding and hash, increasing time and links |
| PROGRAM_PROOFS, OUTSIDE_REFERENCE | Approved program paths, parent, round and independently retained chain reference |
| RECEIPT_GROUPS, RECEIPTS_AND_LEDGER | Missing or changed receipts, failed transactions, ledger reconstruction |
| STORAGE_PATHS, ACCOUNT_HISTORY | Required paths and complete account comparison |
| ORIGINAL_COMPARISON | Exact prior receipt, including byte changes that leave the same parsed records |

Keep the originals and record every disagreement. Report only a coarse stage and the public software revision in [the field thread](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Never send names, addresses, reference values, private receipts, HTML, pathnames or archive files.

## Reproduction

From that folder in a clean Linux checkout with offline dependencies, run

```sh
unshare -rn node --test recognition.test.mjs range-diagnose.test.mjs
unshare -rn node --test reading-model.test.mjs segment-view.test.mjs segments.test.mjs \
  mixed-reader.test.mjs replacement-core.test.mjs archive-window.test.mjs
unshare -rn node --test joint-recovery.test.mjs mixed-disk.test.mjs joint-disk.test.mjs
```

The new controls use invented local records. They include an address coming back, a mismatched name, a changed clock, missing transfer, missing storage, altered post, changed failure status, conflicting and older histories, and reformatting after the seal. The separate [browser exercise](READING.md) uses only public invented fixtures. It checks both language views, an incorrect spelling, the local match, the time switch and forgetting a match.

**Limits of this revision.** The author ran JavaScript in an in-memory V8 harness with stand-ins for Node, files and DOM. On the dated reader, 33 comparison, reading and recovery controls passed. The six additional joint recovery checks include the 125 loss combinations, 68 complete reconstructions and 57 refusals. The two file tests also ran with simulated disks. The offline commands above, native browser run, isolated room, user-device history and independent operator exercise still need repetition on this revision. No deployment, wallet operation, signing, new custody claim or public finality follows.

## Native rerun on 26 December 2026 UTC

[WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8096201287) ran 255 of 255 logbook tests at `318dba3a` on a clean Node 24.20.0 copy with only loopback. That run did not include a browser.

The following rerun used the reader at that same commit with a correction to the Python driver. Its inline regular-expression flag was invalid in the browser bridge. Chromium then passed. WebKit exposed an additional problem with optional screenshots. Playwright injected a style element to synchronize the capture and the reader refused it. The driver now saves screenshots only in Chromium. It still tests WebKit with the full content policy and rejects console errors and network requests in both engines. No page permission changed.

| Invented history | Evidence on disk | Browser observations |
| --- | --- | --- |
| [14 blocks](READING.md) | 21 receipts, three posts, one transfer. Regenerated with the Python example and checked using the ordinary and outside Geth tools. The unextended 12-block control matched the tracked example. | Chromium 145 and Linux WebKit 26.0 each passed at 390, 820 and 1440 pixels. |
| [17 blocks](INTERVALS.md) | 24 receipts and five independently checked heights in each of two encodings. Both account books and both pairs of pages were byte-identical. Omitting any one of the 25 interval files prevented a complete read. | The same six checks passed. The writer, holder paid at the reCAW and holder after the second transfer were distinct. |

The checks covered English and draft Japanese, missing and altered pictures, loading a matching local reserve after a click, unresolved references, times, a local spelling mismatch and clearing a match. No online lookup occurred. Both pages open privately. No personal recovery file was used. The test operator ran both sides. This leaves physical phones, Safari and independently operated custody open.

To repeat, run the generation commands in [READING.md](READING.md) and [INTERVALS.md](INTERVALS.md). Point each variable at the directory containing only the exercise's local files including `mist.html` and `fern.html`. Use Python Playwright and its matching browsers with Linux runtime libraries installed. In this run the WebKit executable was selected explicitly to load its existing private Linux libraries. No reader code was changed for that selection.

~~~bash
set -euo pipefail
umask 077
for widthset in 14 17; do
  if [[ "$widthset" == 17 ]]; then
    export CHECK_HELD_INTERVALS=1
    dir="$PAGES_17"
  else
    export CHECK_HELD_INTERVALS=0
    dir="$PAGES_14"
  fi
  ENGINES='chromium webkit' unshare -rn bash -ec 'ip link set lo up; exec python3 -B "$@"' demo reading-browser.py "$dir"
done
~~~
