# When no surviving archive has the whole history

A holder has the beginning of a funded local trial and the first storage proof. A replacement has only later blocks, their receipts and the final state. **Can those pieces restore the name without a single provider having the complete book?** The offline example does. The holder keeps the original files intact, checks both independently chosen references and rebuilds the whole history before making any private selection.

[Reader](splice.mjs) · [File adapter](splice-files.mjs) · [Public aggregate](splice-example.json) · [Refusals](splice.test.mjs) · [Cold process test](splice-files.test.mjs)

## What was checked

The published example has 11 earlier blocks and 16 receipts. The replacement lacks those records. It adds one block and one receipt for the transfer. Both points require four program proofs and 36 checked storage keys. The assembled book matches the complete 12-block control, including both names and both posts. The positive credit, stake, direct earnings, staking rewards and pending reward follow the transferred name. Some of those fields describe earlier income already in the balance. Do not add them up.

The current holder changes from ownership period 1 to 2. The original writer and the recipient of an earlier like do not change. Missing receipts or storage, replacing only one pin, a different parent, repeated blocks and receipts and changing a retained file after recording all stop the comparison. A valid alternative serialization can yield the same account answer and still fail the earlier copy check. Preserve that discrepancy.

This is an invented example projected from the public state tables. One operator ran the reader in memory with an adapted byte interface and simulated file operations. Four groups of checks passed, including 29 expected refusals. This initial result covers neither Linux file handling nor a guest restart. The complete control, expected heights and fixture references come from the same source. The result establishes no separate custody, observation time, independent checkpoint, consensus finality, transaction sender, execution or release authority.

## Repeat without contacting a service

Use the [Linux offline setup](range.md) with Node 24. Run the two test files in this directory. Check that there are no skipped tests. An active external interface skips the local process test. The cold test uses fresh processes on one machine, without changing the guest boot.

~~~sh
unshare -rn node --test --test-concurrency=1 splice.test.mjs splice-files.test.mjs
~~~

## A new holder's procedure

Agree in advance on two increasing heights from 5 to 4,096, a chain parent, four program identities in order and a reviewed revision. The names, service addresses, trial pins, files, receipts and detailed outputs stay private. A and B act separately. This example uses the variable-height test network profile. It cannot promote reconstructed headers or unverified historical inputs to an outside observation. For the fixed six-file round, preserve [the original procedure](TWO-PROOFS.md) and do not silently switch evidence policy.

1. Before losing the first source, independently [keep the five ordinary files](range.md) through **LOW** in **FIRST**, with its separately retained **FIRST_SEAL**. Acquire and authenticate **ROUND1** and **REF1** outside the archive. A witness must establish the timestamp, operator relationships, parent and program identities through their own records. Do not reconstruct a missing seal and call it the old one.
2. For **HIGH**, require another reference and distinct round. An observer needs independently held headers through HIGH, four new program proofs and the same parent and programs. Each holder obtains both reference pairs independently of the file suppliers. A copy of the archive's own reference is inadequate.
3. Obtain **LATER**, another private directory of exactly five files. Use the same chain-id.json, blocks.ndjson containing only LOW+1 through HIGH, receipts.ndjson with only the new receipt batches, proofs.ndjson and slots.ndjson for HIGH only. Supply a single empty array line for an interval with no receipts. Header roots determine which heights can be empty. No selector, name, wallet, source script or prepared account summary is accepted. Both data sets must already be local before the witnessed outage.
4. Use Linux private directories, mode 0700, files mode 0600 and canonical absolute paths. Work in a single-writer environment. Store the comparison receipt separately from the records. Store its SHA-256 outside both. **OUTSIDE** contains the 64 lowercase hex characters alone, optionally followed by a newline. No URL or credential belongs in the command.

~~~bash
set -euo pipefail
umask 077
common=("$LOW" "$HIGH" "$PARENT" "$ROLES" "$ROUND1" "$REF1" "$FIRST" "$FIRST_SEAL"
        "$ROUND2" "$REF2" "$LATER" "$RECORD")
unshare -rn node splice-files.mjs record "${common[@]}"
sha256sum "$RECORD"
~~~

5. For an outside run the witness records both holders' pre-cutoff receipt commitments privately. After a real restart, check the commitments independently. Only a human observer can confirm that the builder and every fallback are unavailable. Do not switch off any public service. Without those observations mark the run incomplete. Use the same revision and arguments, a previously retained **OUTSIDE**, and a new **OUTPUT** path under a private parent. Preserve any partial directory and retry in a new location.

~~~bash
unshare -rn node splice-files.mjs restore "${common[@]}" "$OUTSIDE" "$OUTPUT"
base=("$HIGH" "$PARENT" "$ROLES" "$ROUND2" "$REF2" "$OUTPUT/ordinary" "$OUTPUT/receipt")
python3 -I -B range-room.py all "${base[@]}" "$FULL_RESULT"
python3 -I -B range-room.py one "${base[@]}" "$ONE_RESULT" < "$PRIVATE_SELECTION"
python3 -I -B range-room.py page "${base[@]}" "$PAGE_RESULT" < "$PRIVATE_SELECTION"
~~~

Pre-create the three result directories empty and private. Read the [offline Journal](READING.md) on the holder's own machine. Each response is private even when it contains a digest. Share only the revision, counts, covered heights, dependencies, clock uncertainty, interruption observed, comparisons actually made and earliest failure. Report a mismatch even if another provider later works. Never post the selected name, address, raw records or private challenge.

## Boundaries

The reader will not fetch a missing prefix or a later state from another endpoint. It replays the complete receipt sequence and compares both snapshots. A later proof cannot fill a hole in an earlier one. Each combined file has an 8 MiB limit. A suffix with overlapping nonempty rows cannot be used. Archive holders can disagree about how their private files are encoded and still reach the same reconstructed book. Compare the answers, never demand identical private receipts. A splice does not establish separate custody of the original trials. [Outside source and witness still needed](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).
