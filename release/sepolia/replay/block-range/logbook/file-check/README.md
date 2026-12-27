# Will the eleven attachments arrive intact?

**Optional delivery practice only.** Find out if a phone, transfer method or receiving device drops a file, changes a name or rewrites text. Use this before booking the [unsigned rehearsal](../WITNESS-DAY.md#agree-before-booking). It cannot identify people, prove pre-outage possession, establish history or authorize a shutdown.

S makes one set of harmless practice files. A and B each get a separate copy from S. Each holder checks all eleven names and every byte against independently generated examples. W can ask each holder for their own result. The builder is unnecessary.

## Everyone · prepare separately

- Agree privately on the delivery method first. Use only existing, independently verified contacts. Do not publish contact details, labels, paths, copies, photographs or chat logs. No working private route means stop.
- Use an ordinary Linux account, Bash, Node 24.20.0, a private local filesystem with `/proc` and working `unshare -rn`. No installation, network access, keys, wallet or account history are needed by the checker. Inspect [file-check.mjs](file-check.mjs) independently from the reviewed revision. Do **not** run code from an attachment.
- Keep this exercise separate from all readers, trial directories, synced folders, real records and production machines. In a fresh shell **in this directory of the reviewed checkout**, run the following. You'll be working in a new scratch folder under your private Linux home. Don't use a mounted Windows drive.

~~~bash
set -euo pipefail
umask 077
CHECK="$PWD/file-check.mjs"
printf '%s  %s\n' f7682fa9c0bd49a18b343271488b03c6c93ce17cc287a407dfd66cf60f3f59c5 "$CHECK" | sha256sum -c --status
DUMMY=$(mktemp -d "$HOME/caw-file-check.XXXXXXXX")
cd -- "$DUMMY"
~~~

The checksum is a copy check. Obtain the revision separately. A checksum delivered by the same person as the program cannot establish its origin.

## S · make the practice set

~~~bash
unshare -rn node "$CHECK" make
~~~

Expect **11 files, 910152 bytes** and an eight-character practice label. Share the label separately with each holder over the agreed second route. It distinguishes batches only. Anyone with the label can regenerate the example files. Use a fresh set for each attempt.

Send the same eleven individual **files** to each person separately over the proposed route. Send only the files listed here. No program, folder archive, conversion or renaming. Do not include the actual trial files.

| Destination folder | Exact filenames |
| --- | --- |
| `ordinary` | `chain-id.json`, `blocks.ndjson`, `receipts.ndjson`, `proofs.ndjson`, `slots.ndjson` |
| `earlier` | `slots-20.ndjson`, `slots-21.ndjson`, `slots-23.ndjson`, `slots-24.ndjson`, `slots-27.ndjson`, `slots-28.ndjson` |

## Each holder · receive and compare

~~~bash
unshare -rn node "$CHECK" inbox
~~~

Import the files via the agreed detachable medium into those two empty folders on your own machine. Use plain local copies, each owned by you, mode 600 under mode 700 directories. Keep the original filenames exactly. No links, subfolders, extra files or running received content. If the route creates a suffix or rewrites a file, record the failure and stop. Do not fix it by hand.

Disconnect the medium and keep the folder still. Run the two lines **one at a time**. When the first line waits for input, type only the eight lowercase hexadecimal characters supplied separately by S, then press Enter.

~~~bash
read -r LABEL
unshare -rn node "$CHECK" check "$LABEL"
~~~

Success says **11/11 names and contents match**. A refusal exits with code 2. An unexpected failure, missing output or interrupted check counts as incomplete. Use a fresh folder for any retry. Never reuse these folders for a rehearsal.

## Report only what happened

Each participant can report their role, whether the proposed route was tried, how many files arrived, whether all eleven matched and any failure class or disagreement. For example, “holder A · practice only · eleven arrived · one renamed · stopped.” Keep each holder's report separate. Do not report a pass on the basis of the other holder's result.

A pass covers a 12-byte example and ten UTF-8 text files of 90830–91070 bytes. It cannot establish transport capacity for larger records, prove which route was used, prove all spare copies are unreachable, or replace the separate checks at [witness day](../WITNESS-DAY.md). Get everyone’s agreement on identity, observation, isolation and timing before collecting anything for the trial.

## Repeat the local checks

In a separate shell in this directory, run `umask 077` and `unshare -rn node --test file-check.test.mjs`. The tests make disposable folders, simulate two local copies and check failures including single-byte changes, swapped supplements, changed names, line endings, permission errors and links. They do not exercise any phone, messaging provider, operator or outage. No new dependencies or changes to either rehearsed reader are required.
