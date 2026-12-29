# Which photos survived?

[Social reader](READING.md) · [Private photo check](photo-copies.mjs) · [Node tests](photo-copies.test.mjs) · [Witnessed trial](range-pair.md)

Losing a picture should leave the words, the original writer and the payment history intact. A picture someone supplied today cannot prove anyone had it yesterday. There are two different checks here. The browser can compare local files now. The optional offline command can also compare what was retained before the outage, subject to whoever supplied and kept those records.

## Try the whole example without Go

Use Node 24. The four test groups are self-contained. The commands that split the work between processes use Linux, user namespaces and private local storage. Use an offline guest under your control. No download, installation, account, network service or wallet is needed once you have the reviewed source. From the repository root, run the following.

~~~bash
cd release/sepolia/replay/block-range/logbook
node --test --test-concurrency=1 photo-copies.test.mjs
~~~

To run the exercise in separate processes, use an existing private working area for TMPDIR. It must be on a local filesystem, outside the checkout and accessible only to you. Keep the absolute paths free of links. Never use a personal recovery folder for this test.

~~~bash
set -euo pipefail
umask 077
work=$(mktemp -d)
work=$(realpath "$work")
mkdir -m 700 "$work/input" "$work/read-a" "$work/read-b" "$work/loss"
unshare -rn node photo-setup.mjs "$work/input"

# The setup process is gone. Copy only the listed inputs to each new room.
for side in a b; do
  held="$work/input/$side"
  dest="$work/room-$side"
  mkdir -m 700 "$dest"
  cp -R "$held/ordinary" "$held/pins" "$held/first-after" "$held/reserve-after" \
    "$held/first.json" "$held/reserve.json" "$dest/"
  unshare -rn node photo-reopen.mjs "$side" "$dest" "$work/read-$side"
done
cmp "$work/read-a/mist.html" "$work/read-b/mist.html"
cmp "$work/read-a/fern.html" "$work/read-b/fern.html"
unshare -rn node photo-loss.mjs "$work/loss"
~~~

The [setup](photo-setup.mjs) uses [a JavaScript construction](photo-example.mjs) of the [Python example](invented.py) in reading mode. Its 14th header must match the [earlier browser control](reading-drill.mjs). The transaction commitments are placeholders. It models the four storage tables from height 11. Each run covers two names, three posts, 21 receipts, one revert, one funded handoff and 39 terminal slots. A and B receive different bytes. B gets the same responses in reverse order inside ordinary JSON-RPC envelopes. Their own backup digests must differ. Each complete book and both pages should agree.

The [read process](photo-reopen.mjs) never imports the generating code. The [interruption exercise](photo-loss.mjs) builds new directories and expects 28 torn inputs to stop without emitting example pages. This exercise deliberately checks its own ancillary photo inventories. A damaged inventory prevents that **additional comparison**. For real files, the [ordinary reader](range.md) and [Journal](READING.md) never require this inventory or a third party.

| Check | Expected on the invented records |
| --- | --- |
| Mist's ledger | 41,900 credit, 100 stake, 1,600 direct earnings, 5,400 rewards and 0 pending in trial units. Do not add past earnings to credit. |
| First and last posts | The first writer received the like credit at the time. The writer of the later post holds the name at recovery. |
| Unavailable pointer | Fern's reply keeps its text and unchecked reference. No invented parent, payer or link. |
| A and B | One first copy is missing a JPEG, the other has altered bytes. Two unavailable references before the reserve, one after. Both must report **PARTIAL**. |
| Lost ledger input | No new account or post view. Neither a photo nor a prior HTML file can supply the missing transfer. |

Open the freshly produced mist.html offline. Under **Local pictures**, select the files in the corresponding reserve-after directory. The reader matches one JPEG without showing it. Choose **View reserve** on the early post. Try the altered file under first-after at station B. The missing picture on the later post must remain missing. Test the Japanese labels, a nonexistent bookmark, the activity tab, then **Clear files**. Up to 16 files per copy, 400 KiB each. No filenames enter the page text. Selecting a new set replaces only that side. Clear or leave the page to discard both selections. Image bytes are checked again before explicit display. The browser does not check a save date, read the command's inventory or attest to custody.

With Python Playwright and browsers already installed, the [browser exercise](reading-browser.py) accepts either **invented** output directory. Never point browser automation at private records.

~~~bash
unshare -rn bash -ec 'ip link set lo up; exec python3 -B reading-browser.py "$1"' demo "$work/read-a"
~~~

## Check optional copies for your own five-file trial

This extension takes the [ordinary five-file format](range.md) only. It never replaces either proof in a two-height trial, signed bodies in a linked trial or the comparison after an observed cutoff. If you use those modes, keep their original requirements and use the browser for optional local matching. No change to the eligibility of an outside trial follows.

Before the cutoff, agree on a complete local history, program identities, independently sourced reference and round. Each holder must check and separately keep the SHA-256 of **their own exact receipt file**, including its final newline. Obtain whole public-photo collections as data, without requesting a single name, file hash or selected post from a provider. This tool reads existing copies only. No service, automatic export of the original database or rescue from a provider is implied.

Keep the two sets in separate trusted, private directories. The only paths read inside them have a 64-digit lowercase SHA-256 and the suffix .jpg. Unreferenced entries are ignored. Never execute received material. Work on a stable private filesystem in an isolated Linux guest with canonical absolute paths, directories 0700 and files 0600 owned by the guest user. Keep copies, inventories, pins and comparison outputs confidential. Do not share private files, command transcripts, addresses, names or digests online.

~~~bash
set -euo pipefail
umask 077
base=("$N" "$PARENT" "$PROGRAMS" "$ROUND" "$REFERENCE" "$ORDINARY" "$RECEIPT_PIN")
unshare -rn node photo-copies.mjs keep "${base[@]}" first "$FIRST" "$F"
unshare -rn node photo-copies.mjs keep "${base[@]}" reserve "$RESERVE" "$R"
~~~

Keep F and R with the original collections. Before an outage keep their exact SHA-256 values elsewhere. FPIN and RPIN are separate private files containing those values, one lowercase digest each. Have the witness record when the evidence was held and any common source or custodian. If there is no second copy, omit the second command and the last three arguments below.

~~~bash
unshare -rn node photo-copies.mjs compare "${base[@]}" "$NEW_PRIVATE_REPORT" \
  "$SURVIVING_FIRST" "$F" "$FPIN" "$SURVIVING_RESERVE" "$R" "$RPIN"
~~~

Use a fresh output path. Each call rebuilds the full ledger and checks the original receipt before inspecting pictures. For a completely lost collection supply a new empty directory and record that fact. Missing observations, changed pins or mixed receipts halt this optional comparison. The report groups by digest. Each private row lists the hash, post count, first copy before and now, reserve before and now, and which surviving source still matches. Aggregate counts distinguish files from affected posts. An altered entry can count as refused even when the reserve matches.

**ALL_REFERENCES_RECHECKED** requires a prior match and a current match on at least one same copy for every digest. **LATE_BYTES** means that at least one present picture lacked that continuity. **PARTIAL** means one or more pictures remain unavailable. **NO_REFERENCES** makes no retrieval claim. A successful command means a comparison was written, even if it reports missing material. The command checks the post reference format, exact bytes and the bounded JPEG envelope. It never invokes a decoder or verifies a transaction signature. A structurally matching JPEG could still fail to display. Even a valid pin does not prove when or by whom a copy was held.

## Evidence on 26 December 2026 UTC

Four JavaScript groups ran in memory, including 39 refusal assertions. The split recovery used two freshly populated file adapters with the generating modules unavailable and no initial picture directories. Both pages matched on each side. The separate 28 torn copies produced no pages. A simulated DOM checked file selection, replacement, cancellation, duplicate files, delayed completion, a decoder failure, an absent reference, English and draft Japanese. These checks substituted filesystems, network state and browser APIs. The actual Linux split, browser run, outside media custody, working external archive, authenticated reference and witnessed outage remain **unverified** for this change.

For [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) please identify the revision, scope, independent roles, shared dependencies, aggregate coverage, first mismatch, observations of timing and checks skipped. A missing photo is a finding, not a reason to hide the result. Keep the trial private.
