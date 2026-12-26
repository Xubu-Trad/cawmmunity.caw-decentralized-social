# Two damaged disks, one original receipt

Can an operator still reopen a funded name when neither local disk has a complete copy? This optional step recovers the **exact original ordinary response files** from two incomplete sets of rows, offline. It cannot manufacture a missing transfer, replace either storage proof, substitute a new seal, confirm an outage or choose the account. The [regular reader](range.md) or [two-height reader](TWO-PROOFS.md) has to verify the restored files before a name can be selected.

[Bytes and inventory](row-index.mjs) · [Isolated command](row-repair.mjs) · [Failure controls](row-index.test.mjs) · [Interrupted writes](row-repair.test.mjs) · [Two-height test](two-proof.test.mjs)

## What one holder needs before the outage

Keep two copies under **your own** custody. The second can use a different response order and JSON-RPC IDs. Keep the original receipt, its digest, a private row inventory with its own digest, the authenticated reference and all ordinary reader inputs away from the service. Confirm these separately before the cutoff. The inventory contains the row order, payload hashes and any original numeric RPC IDs. It contains no post text. Keep it private anyway. Anyone with candidate records can test them against these hashes. The tool cannot prove when or from whom you received a file. A witness has to observe custody and outage independently.

A holder with one complete copy can always skip this and use the original reader. A second holder's files must never rescue an independent solo test. Data obtained after the cutoff or from the other participant can only support a later repair, with the earlier failure still recorded. Neither the two original trials nor the retained volunteer examples in #73 can be upgraded to independent custody after the fact.

## Test on invented data first

Use an isolated Linux guest under your control, Node 24.20 and a trusted checkout. No install, Go process, archive service, credentials or signing is required for these inputs. The test directory must be private. The third test file includes a check through the existing six-file reader.

~~~bash
set -euo pipefail
umask 077
cd release/sepolia/replay/block-range/logbook
unshare -rn node --test --test-concurrency=1 row-index.test.mjs row-repair.test.mjs two-proof.test.mjs
~~~

The 14-block [Journal example](PHOTOS.md) has 38 rows across five files, 21 receipts and 39 terminal storage slots. The tests alternate surviving rows across two disks. Neither disk alone can produce the original book. One has compact JSON and the other has reversed JSON-RPC replies. Both original encodings must restore byte for byte in either disk order. The normal reader compares both account histories. The first writer receives a like in ownership period one. The name's later holder is the writer at sequence three. Recovered credit is 41,900, stake 100, direct earnings 1,600, rewards 5,400 and pending 0, in test units. Do not add the earnings to the credit a second time.

On 26 December the four in-memory row groups passed. Removing each of 38 rows from both copies stopped every reconstruction. An unrelated row stopped the read even with a complete second copy. Simulated private directories covered both encodings, five interrupted destinations per encoding, preservation of prior files and zero name reads. Six existing and extended proof groups also passed in an adapter. The 12-block control lost the receipts and the earlier proof on one disk, and the chain ID, blocks and later proof on the other. Both storage checks at 11 and 12, the entire book and the selected history matched the originals after reassembly. The host filesystem, actual process isolation, external operators and native rerun are **unverified** for this addition.

## Keep the compact inventory

Use the exact same setup and mode as the original trial. Stop if the original receipt check failed. In the logbook folder, set the input paths below to **canonical absolute paths** under private 0700 directories. Use only local files, mode 0600, one hard link, no symbolic links. Keep $RECEIPT and its independently witnessed fingerprint $RECEIPT_PIN outside the archive. A pin file has 64 lowercase hex digits and an optional newline. Choose a new file for $INDEX.

~~~bash
set -euo pipefail
umask 077
unshare -rn node row-repair.mjs keep "$RECEIPT" "$RECEIPT_PIN" "$ARCHIVE" "$INDEX"
sha256sum "$INDEX"
~~~

Record the resulting index fingerprint separately as $INDEX_PIN **before** disconnecting. Do not derive either pin from a replacement archive. Verify the reserve by attempting an offline check with your two copies while the originals are still untouched.

## After a loss

Only a test operator may interrupt their own disposable practice setup. Never delete records for this test. FIRST and RESERVE are private input folders containing the surviving ordinary files, under their exact original filenames. Omit a wholly missing file. Each folder needs at least one file. Every remaining file must be intact at row boundaries, with at least one complete row. A line torn in the middle fails. Preserve the original and any discrepancy, and recover missing rows only from previously retained inputs.

~~~bash
inputs=("$RECEIPT" "$RECEIPT_PIN" "$INDEX" "$INDEX_PIN" "$FIRST" "$RESERVE")
unshare -rn node row-repair.mjs check "${inputs[@]}"
# Set RESTORED to a different empty private directory.
unshare -rn node row-repair.mjs restore "${inputs[@]}" "$RESTORED"
~~~

**Read the result.** Counts distinguish records from the first disk, reserve, both, neither and unexpected answers. `missingByFile` is in the order chain ID, blocks, receipt batches, program proofs and storage. For six files it ends in the earlier and later storage sets. `complete` requires the exact original whole-file digest from the separate receipt. `semanticReplay` stays false. A nonzero exit or missing completion means stop. A failed write can leave a partial destination. Preserve it and retry in a fresh directory. No resume overwrites partially written files.

Re-run the normal reader with its independently retained reference, pinned receipt and original mode. For five files, CHECK is an empty private output directory.

~~~bash
original=("$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$RESTORED" "$RECEIPT")
python3 -I -B range-room.py check "${original[@]}" "$CHECK"
~~~

For two heights use the [original two-height setup](TWO-PROOFS.md#a-new-separately-held-trial) with the same prefix and side inputs.

~~~bash
python3 -I -B range-room.py "${prefix}check" "${original[@]}" "$CHECK" "${side[@]}"
~~~

A linked trial still requires the previously verified full transaction archive, approved binary and digest. Missing bodies cannot be inferred from receipts. After successful replay, use the normal offline full and selective commands. If participating in a comparison, retain the original station records, clock conditions and all prior failures. No replacement of a witness record or trust decision is allowed.

## Compatibility

Compact LF-terminated JSON only. Payload keys must keep their original order. Each RPC envelope must contain `jsonrpc`, `id`, `result` in that order, version 2.0 and a numeric ID from 0 through 2147483647. The primary and reserve can choose different IDs, envelopes or row order. Rewrapping uses only a previously retained layout. Unknown, duplicate, malformed and cross-file rows stop recovery. A file is limited to 8 MiB, a row and the complete index to 1 MiB each. At most 4096 blocks and receipt batches, four program proofs and 96 replies per storage set are indexed. Legacy zero-leaf controls and unsupported encodings must use their original procedure. The six-file reader still enforces its own stricter storage limits. Keep all files, hashes and identifiers private.
