# Earlier posts when newer records are missing

Imagine losing access after block 12. You still hold everything through block 11, and an observer has kept the headers through 12. In this example the transfer happens in the missing block. The earlier balance and holder would mislead the reader.

Use **past-page** only to read the earlier posts. The reader labels the interval it cannot reconstruct, dates every holder, and leaves the current holder and balance unknown. It keeps the writer, the actor and the recipient at the time of each action distinct. It displays historical charges. If either the earlier record or its connection to the newer observation fails verification, it refuses the page. It never invents missing entries, owners or attachments. The separate [full reader](READING.md) still requires complete inputs.

## Before the outage

* Keep the [five ordinary files](range.md), matching parent, ordered programs, height N, challenge, independently checked reference and separate local receipt. The starting history must be complete from block 1 through N. No receipt is created by this view.
* A reference observer separately retains [a later observation](WATCH.md) using the same programs and parent, a different challenge and a higher height M. Independently obtain the later tip, reference and observer seal. Check custody, the source of the pins, collection dates and the observer's identity away from the archive. This code cannot establish those facts. If only a builder-supplied copy exists, identify it as practice.
* Prepare a trusted reader in advance. Use a Linux station with Node 24, Python 3, bubblewrap and unprivileged namespaces. Keep every input in its own regular file, 0600, no symlinks. Use separate 0700 directories and absolute paths. No downloaded code from the archive. Keep the selection offline. Never type it in a shell command.

## Read in isolation

After disconnecting, from this directory use the original files as held. N and M are decimal block heights. All other variables below are absolute paths. OUT must exist and be empty. CHOICE is a local file containing the spelling alone. Do not share the output, the selection, paths, addresses, references, secrets or individual records.

~~~bash
set -euo pipefail
umask 077
rc=0
python3 -I -B range-room.py past-page "$N" "$PARENT" "$ROLES" "$ROUND" "$REF" \
  "$HELD" "$RECEIPT" "$OUT" "$M" "$NEW_TIP" "$NEW_ROUND" "$NEW_REF" "$NEW_SEAL" \
  "$NEW_OBS/headers.ndjson" "$NEW_OBS/programs.ndjson" < "$CHOICE" || rc=$?
test "$rc" -eq 3 && test -s "$OUT/past-only.html" || exit 2
# Stop here. Keep this distinct from a successful recovery.
exit 3
~~~

* **Exit 3** and `PAST_ONLY_INCOMPLETE` mean a local earlier view was written. Open it only in a trusted offline profile. Even a fully validated prefix never counts as a recovered funded account, current checkpoint or witnessed trial.
* **Anything else** is unexpected for this command. Stop. Disregard any output. Preserve the original files unchanged and retain a private record of the missing or conflicting input. Never adopt replacement pins supplied with a repair.
* Only this explicit mode branches into the earlier view. There is no automatic downgrade on a failed normal read, no partial block, no fallback to a single proof in the two-proof format and no claim that a reference is a signed parent. The label covers the interval through M. There may be further unknown blocks after M.

When a replacement source becomes available, [collect the missing range](EXTEND.md) into another private directory. Reopen and verify the full result against the later independent reference. Read it in a fresh output directory and compare the old bookmarks, authors, payments and any transfers. An older saved HTML file never updates itself.

## Reproduce the change

From a clean checkout with the dependencies above, use only the invented example. The optional browser check also needs Playwright, Chromium and WebKit already installed. The example generates its own comparison values. It tests failure handling without establishing independent custody.

~~~bash
node --test archive-window.test.mjs reading-model.test.mjs
unshare -rn python3 -B past-browser.py
~~~

The Linux exercise runs four refusals, two incomplete reads and two repaired controls through the room before opening any pages. It checks both languages at 390, 820 and 1440 px. The browser setup uses no personal archive. The broader signed-history exercise in [READING.md](READING.md) covers deliberately absent and altered media.

### Evidence for this change

The five earlier model groups passed under the same adapter. The three new JavaScript test groups ran against the public fixture in a V8 harness with file and byte adapters. They included 34 refusals. One recomputed, internally consistent alternative chain failed the earlier boundary. Another trial altered a credited recipient in both the event and the activity index. Rewinding all ownership changes still caught it. The full comparison showed the block 12 transfer with positive trial credit, stake and pending earnings.

A separate in-memory run exercised both command functions and generated page scripts under a small DOM adapter for two names, two languages and two history lengths. It checked the script and style digests, lost bookmark and tab changes. Sixteen damaged inputs failed before the JavaScript selector read. Connected mode, a wrong command and an extra argument also failed. These are source checks only. The real Node suite, Python wrapper, Linux room and browsers need a fresh run for this revision. Earlier measurements apply only to their named revisions.

For the [operator trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103), publish only the reviewed revision, whether an earlier view or a full comparison was reached, the type of missing data, and the first disagreement. **Partial remains incomplete** even when both holders agree. External custody, an independently authenticated starting point, a witnessed outage and a separately operated social reading remain open.
