# Recover a name when no archive kept a whole receipt block

Two readers have copies of different receipts from the same block. The first lost some headers. The second lost part of the account proof set. Neither kept a complete history. Can a third reader reconstruct the account using only the surviving evidence, after both stop serving requests?

[Receipt reader](fragments.mjs) · [Failure cases](fragments.test.mjs) · [Rehearsal](fragments-check.mjs) · [Extend the read to storage](ADOPTION.md) · [Known trial controls](RETENTION.md)

The new reader accepts individual receipts out of order. It needs no transaction hash list, per-source RPC layout or successful connection to either provider. It separates **untrusted pieces** from **verified history**. An incomplete collection never yields a partial account or a balance of zero. Its output history is an input to the existing state and activity readers.

When **neither holder has the missing transfer receipt**, [replay the required earlier transactions](../eels/GAPS.md). Once all headers and terminal paths are checked and only receipt positions remain, `--headers` exports the verified header chain with no transaction labels to the repair reader. Use the same arguments as `--plan` and redirect the result to a separate private file. A plan on its own cannot supply the missing receipt.

## Short run on invented records

Use Node 24.20 on Linux, a private native filesystem and the checked-in inputs. From the root of this checkout, without a running application or an RPC endpoint, run the following commands.

```bash
set -euo pipefail
umask 077
d=release/sepolia/replay/block-range
l="$d/logbook"
work=$(mktemp -d)
node --test --test-concurrency=1 "$l/fragments.test.mjs"
node "$l/fragments-check.mjs" > "$work/two.json"
cmp "$work/two.json" "$l/results/fragments-two.json"
```

The producer splits four blocks at heights 5, 6, 7 and 8. The holders get alternating headers and program paths and disjoint receipt positions. Each supplies only half the required storage keys at each point. The incoming files are copied to the receiver, then both temporary source directories are removed. The reader does not use the producer’s account choices or reference output. The harness interrupts only its own receiver after the final receipt file is linked, deletes the delivered input files and restarts from the saved pieces alone. It also removes the candidate files after verification and tests continued operation with the verified history.

The first name changes hands at height 12. The reader checks each choice privately with both sets of evidence. Reversing the order of the two holders must give the same complete results. Deleting one of the required storage paths must leave no account output. The test covers process interruption. Abrupt hardware power loss and two independently managed archives still need separate exercises.

## After the transfer

Generate the extended, invented record using the [pinned EELS environment](../eels/README.md) and its two variables. No chain transaction or signing is involved.

```bash
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$l/invented.py" "$work/later" --extended
node "$l/fragments-check.mjs" --extended "$work/later" > "$work/four.json"
cmp "$work/four.json" "$l/results/fragments-four.json"
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs
```

Height 13 has two additional receipts, the new holder’s deposit and publication. Both are needed before the reader can check the withdrawal at height 14. The earliest version of this test wrongly expected the same four split blocks as the short exercise. It failed. The harness now checks all five heights against the actual intersection of both holders’ receipt inventories. The earlier writer, ownership epoch, post content, pool and wallet balances are compared with the uninterrupted record at every selected height. [Expected accounting](CONTINUATION.md#what-to-check-without-trusting-the-reader).

## Missing transfer in the two original 170-block histories

[Receipt repair trial](fragment-trial.mjs) · [Observed results](results/fragments-trials.json) · [Trial 1 control](results/stop-first.json) · [Trial 2 control](results/stop-second.json) · [Earlier execution comparisons](../eels/README.md)

The receiver got every header and every program path but lacked the transfer receipt. In both delivery orders it identified only position zero at block 20 as missing. A real receipt from the other local trial at the same height and position failed. The request stayed unchanged and no usable history appeared. Providing the right receipt alone completed the history. In both funded rehearsals the holder and epoch changed at the transfer, the positive holdings survived and the prior post kept its author. Each history matched its own earlier digest at all 11 heights in both orders. That is **22 distinct views across two histories**, each read twice. These trials had 29 receipts each and no multi-receipt blocks. The invented histories cover split blocks.

The replay uses private copies of the two earlier retained directories. It does not publish those files. A holder can place the original `roles`, `blocks.ndjson`, `receipts.ndjson` and `proofs.ndjson` in each of two separate private folders under a trusted parent and use the command below. Only the short and extended invented examples are fully reproducible from this repository alone. The trial harness models two holders by partitioning a local copy. It reads the original records and comparison results to stage the exercise. The receiving process gets only its pins and pieces. It cannot open the original files via the protocol. The test does not sandbox the receiver from other local files.

```bash
node "$l/fragment-trial.mjs" "$PRIVATE/first" "$PRIVATE/second" > "$work/trials.json"
cmp "$work/trials.json" "$l/results/fragments-trials.json"
```

## Results on 20 December 2026 UTC

| Scenario | Complete | Incomplete | Receipt split | Extra check |
| --- | ---: | ---: | --- | --- |
| [Two heights](results/fragments-two.json) | 8 private reads | 8 refusals | 4 blocks | Receiver stopped once per order |
| [Four heights](results/fragments-four.json) | 16 private reads | 16 refusals | 5 blocks | Receiver stopped once per order |
| [Two original trials](results/fragments-trials.json) | 4 matches of 11 views | 4 wrong-history repairs refused | One missing transfer per run | Comparison with pre-existing digests |

All **169 state and history tests** passed on Linux with Node 24.20.0, including eleven receipt reconstruction tests. There were no skips. The first two rows count private storage reads, separately from the transfer tests. Linux system-call traces of all three Node commands and their descendants recorded zero `socket` or `connect` calls. Use `strace -f -qq -e trace=socket,connect -o "$work/trace"` before each Node command. Child exit signals also appear in the output. Check the calls themselves. Keep trace files private.

[ahdmesh’s independent R-07](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7890040737) covered the **earlier** two-height [storage recovery exercise](ADOPTION.md). That reproduction did not cover this receipt reader. Independent reproduction of this change, a second operator keeping their own copy ahead of an outage and an independently established starting point remain open.

## Receiver procedure

First establish the expected terminal block hash, ordered program addresses and runtime hashes, and program binding using evidence **independent of the incoming archive**. The numeric chain ID by itself cannot identify the trial. This is a bounded local Cancun profile with its own genesis and fixed schedule. Never use a public network tip for this exercise.

Each holder can provide files containing ordinary results of `eth_getBlockByNumber(n, false)`, `eth_getTransactionReceipt`, `eth_getBlockReceipts` or terminal `eth_getProof` with no storage slots. One result or JSON-RPC success envelope per line. A receipt can be alone, in a partial block batch or in an ordinary complete batch. Empty arrays prove nothing. Do not include signed bodies, private material, account exports or selected names. Store the files locally in a reader-owned private directory, mode 0600, under a trusted parent. Keep the evidence and plan private. The proof importer takes storage replies separately.

```bash
umask 077
anchor=("$END" "$TIP" "$BINDING" "$ROLES")
dest="$HOLD/incoming"
node "$l/fragments.mjs" --join "$dest" "${anchor[@]}" "$HOLD/one.ndjson"
```

A partial join returns exit 2, empty standard output and an **INCOMPLETE** diagnostic. Inspect coverage separately. If the plan fails, treat that as an error, never as evidence of completeness.

```bash
node "$l/fragments.mjs" --plan "$dest" "${anchor[@]}" > "$HOLD/missing.ndjson"
node "$l/fragments.mjs" --join "$dest" "${anchor[@]}" "$HOLD/two.ndjson"
```

The plan gives only header heights, terminal role indices and missing receipt positions. Positions are zero-based. When the tail is unknown it asks for the next unseen position and marks `tailUnknown`. An empty plan still requires successful installation. Run `--join` with the same arguments and no incoming paths to finish after a stop. Use the resulting `$dest/history` as the history input to [adopt.mjs](ADOPTION.md#use-an-existing-local-copy-of-this-layout). Make the username selection offline with [gather.mjs](GATHER.md).

### What protects the result

- Block positions, type, ordering, gas, logs, blooms, receipt roots, program proofs, the anchored header chain and event accounting are checked before a complete history is used. The receiver verifies the retained files again. It does not accept a reported transaction hash or an RPC list length as proof of completion.
- The private staging directory holds bounded, normalized candidates. It can contain unverified or wrong records before all headers arrive. The digest detects changes to a stored file. It cannot establish origin. Later input cannot replace an earlier conflicting record. If a set conflicts, isolate and verify a clean selection in a fresh directory from known inputs. Do not reuse a failed run as a successful result.
- Up to 64 retained pieces, 8 MiB per piece, 32 MiB retained and 40 MiB read per attempt. At most 32,768 input lines and records are considered. The underlying stricter receipt, block, line and proof validation still applies. Resource limits and unavailable data can cause a refusal.
- No registry, relay, identity service, special signer, upgrade switch, fee destination or administrator is introduced. This code makes no network request. It cannot recover a key or private message. The receipt root establishes a sequence of receipts under the supplied header. Transaction-body association, independent execution, public finality and initial trust require separate evidence.
