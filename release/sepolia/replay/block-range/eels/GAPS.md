# Replace a missing transfer receipt with earlier transaction data

[Python receiver](receipt_gap.py) · [Public tests](test_receipt_gap.py) · [Two local trial checks](check-receipt-gap.mjs) · [Receipt collection](../logbook/FRAGMENTS.md) · [Ordinary execution](ORDINARY.md)

What can you do if neither copy holds the receipt for a username transfer? The receipt reader can identify where the gap is. If transaction bodies survive, another reader can execute just the beginning of the trial and return the missing receipt. It can do this without a complete copy of all the later bodies, any supplied receipts, state tables, account names or an RPC service.

This exercise is for **already mined records from the locked local Cancun trials**. Public Sepolia has different blocks. Independently authenticate the trial, ending height, final header hash and expected list of four programs with their runtime hashes and binding. None of the commands can prove where those anchors came from. Do not fetch, sign or broadcast a transaction for this exercise. Work in a private offline directory with trusted tools.

## Steps for a holder

Use Linux, Node 24.20 and [the pinned EELS interpreter and sources](../../diverse/eels/README.md). Set `CAW_EELS_PYTHON` to the absolute path of the virtual environment’s Python executable and `CAW_EELS_SOURCE` to the absolute path of the pinned execution-specs `src` directory. From the repository root, define the following paths and run the small tests. The tests exercise data handling, placement and refusals with deliberately non-executable examples. They do not need an original trial.

```bash
set -euo pipefail
umask 077
d=release/sepolia/replay/block-range
e="$d/eels"
l="$d/logbook"
lock=release/sepolia/funded-build.json
work=$(mktemp -d)
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
reader() {
  "$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$@"
}
reader "$e/test_receipt_gap.py"
reader "$e/test_ordinary.py"
reader "$e/test_independent.py"
node --test --test-concurrency=1 "$l/fragments.test.mjs"
# For the full state and history regression set on the supported Linux host
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs
```

Stage both holders’ records in a new [receipt directory](../logbook/FRAGMENTS.md#receiver-procedure). Continue only if the sole missing information is receipt positions. Keep the same receiver directory, end hash and local program file. The new `--headers` command is read-only. It refuses output if any links or terminal program paths are missing or the collection is already complete. The headers omit transaction labels and candidate receipt data.

```bash
DEST="$dest"  # existing destination in the receipt procedure
pin=("$DEST" "$END" "$TIP" "$BINDING" "$ROLES")
node "$l/fragments.mjs" --plan "${pin[@]}" > "$work/gaps.ndjson"
node "$l/fragments.mjs" --headers "${pin[@]}" > "$work/headers.ndjson"
in=("$lock" "$END" "$TIP" "$work/gaps.ndjson" "$work/headers.ndjson")
reader "$e/receipt_gap.py" --plan "${in[@]}" > "$work/required.ndjson"
```

The Python plan lists just the nonempty blocks needed for replay by height and committed block hash. For a surviving copy of some transaction groups, append their paths. A plan with no rows means each required transaction root has a matching candidate. Only the repair step executes those candidates.

Each source file contains one JSON value per nonempty block, in any order. For a single transaction use the quoted raw hexadecimal body, or the successful JSON-RPC response containing it. For a block with several transactions use a JSON array of raw hexadecimal bodies in the original transaction order. Keep raw trial records private. No requests, sender addresses, transaction hashes, block numbers or provider credentials belong in this input. A plan may contain block numbers and hashes. Keep those in the plan file. The code accepts no callbacks or network locations.

```bash
reader "$e/receipt_gap.py" --plan "${in[@]}" "$PART_A" > "$work/still-needed.ndjson"
reader "$e/receipt_gap.py" --repair "${in[@]}" "$PART_B" "$PART_A" > "$work/fill.ndjson"
node "$l/fragments.mjs" --join "${pin[@]}" "$work/fill.ndjson"
```

If no paths are missing, the ordinary receiver reopens the complete history. Only then use the existing [offline reader](../logbook/README.md). A plan, a reconstructed receipt or a file left on disk after an error is insufficient on its own. The shell commands above stop on error. A failed Python verification returns code 2 without a partial receipt. Retain good evidence and try a clean copy of the incomplete part. Never replace a pin or infer a zero balance to continue.

## Why the prefix is sufficient here

1. Verify every header, including the later ones, against the expected genesis, time schedule, parent links and external ending hash. The hash of an early block by itself is insufficient. The plan chooses which positions to try. The local receipt reader verifies the result independently of that choice.
2. Recompute the ordered transaction trie of each raw group and place it at the matching header. Reject foreign, ambiguous or out-of-range groups and contradictory copies. Ignore RPC IDs. A block with a nonempty transaction root cannot be treated as empty. The trial only accepts type 2 transactions with empty access lists.
3. Execute through the last affected block, with a minimum of the first five blocks for the locked trial. Recheck canonical bytes, transaction origins, creation code and dependency addresses, ordered transaction and receipt roots, withdrawals, logs bloom and gas through that point. Trial senders have synthetic gas headroom. The initial native allocation and full world root are outside this exercise.
4. If the final receipt index was unknown, execution supplies the remaining positions. Buffer the answer until the full requested prefix has succeeded. Return only the missing records. The receiving reader verifies the complete ordered receipt groups, all header links and terminal program paths again. It can then derive public activity, earlier writers and the current holder. End state verification and matching independent execution results are separate checks.

Inputs are restricted to trusted private paths on local Linux storage. At most 4,096 blocks, 128 positions per block, 64 raw files, 40 MiB total input groups, 8,192 groups and 16 MiB of reconstructed prefix blocks. Additional record, size and gas limits apply. Work with owner-only regular files, no symlinks and a private parent directory. The program lock is checked by digest. An oversized or unsupported history can fail closed even if it is genuine.

## Local trial procedure

The following comparison requires prior possession of the two matching private histories. The repository provides the code, control digests and aggregate results. It does not publish the archived transaction data, posts, accounts or original records.

- `HELD/first` and `HELD/second` hold the private [receipt files](../logbook/FRAGMENTS.md#missing-transfer-in-the-two-original-170-block-histories) and roles.
- `FIRST` and `SECOND` are the two original local `community.caw/local/block-range/1` captures. Only the staging harness opens these. The repair worker sees raw groups for the prefix only.
- `STATE` holds the earlier `reference-first.json` and `reference-second.json` execution reports plus `first-97.json`, `first-170.json`, `second-97.json` and `second-170.json` table frames. The independent checks compare these only after reconstruction.

```bash
node "$e/check-receipt-gap.mjs" "$HELD" "$FIRST" "$SECOND" "$STATE" > "$work/trials.json"
cmp "$work/trials.json" "$e/results/gap.json"
```


### Repeat with independent filesystem and network boundaries

Use unprivileged Linux namespaces, Bubblewrap and separate, dedicated runtime and source directories. This profile uses Linux x86-64 with the Debian multiarch library layout, a standalone Python installation, a distinct virtual environment linked to it and an existing copy of the pinned EELS sources. Do not grant extra permissions if the host cannot provide this boundary. Record that run as unavailable.

```bash
node "$e/check-receipt-gap.mjs" --isolated "$HELD" "$FIRST" "$SECOND" "$STATE" > "$work/isolated.json"
cmp "$work/isolated.json" "$e/results/gap-isolated.json"
```

In both runs a staging process holds both originals and the comparison files. In the isolated run the Node receiver can access its receiving directory and the allowed Node code and runtime. It may write only during the join. The separate Python reader gets read-only mounts for the staged plan, headers and candidate groups, the four reader files, lock and required dependencies. No source archive or account export is mounted for either worker. Network namespaces expose loopback only. The Python probe checks for a read-only working directory and absent Node receiver and expected result file. The driver removes the staged transaction folder before giving the reconstructed receipt to the Node process.

## What the test measures

[Ordinary run](results/gap.json) · [Isolated run](results/gap-isolated.json)

At block 20 in **each** of the two local histories, remove the only transfer receipt from every incoming piece. The partial receiver retains 28 of 29 receipts. Two of the 29 record reverted transactions. It checks all 170 headers and all terminal program paths but cannot release a history. Supply the replay process with transaction groups from blocks 1–19 in two reverse-ordered files with uninformative RPC IDs.

1. Request exactly the block 20 body. Refuse a missing body and a valid body at the same height from the other trial. Refuse a broken link at 170, well after the transfer. Reject a conflicting final input even after the correct answer has arrived. Each rejection exits with no record on standard output.
2. Supply the right body. Replay the first 20 blocks with 20 raw transactions, no original receipts, and no transactions from blocks 21–170. Recover one receipt. Compare every field of the normalized projection with the removed record. The projection excludes RPC-only transaction labels.
3. Reopen the full history. Confirm the change of owner and ownership epoch across blocks 19 and 20, preservation of the earlier author and posting height, and unchanged positive account components. Overlapping views of earnings must not be added together.
4. Compare against **previously computed** execution controls at 7, 13, 17, 19, 20, 25, 97, 98, 99, 169 and 170. Check the stored account values for all four programs at 97 and 170 and the original digest of all comparison views. These checks do not re-execute the later transactions.

## Results and boundaries · 20 December 2026 UTC

Both 170-block trials passed in the ordinary and isolated environments. The two reports agree except for the isolation flag. In each environment the comparison covered 22 account readings, two exact receipt repairs and eight refusals. There are only two underlying histories. All 180 JavaScript checks passed, as did 11 Python gap checks, seven ordinary-input checks and nine execution checks. One negative control rebuilds a linked header sequence all the way to a matching tip using the wrong genesis. Another passes data placement and must still fail on transaction decoding.

We used Node 24.20.0, Python 3.12.16 and Bubblewrap 0.6.1 on Ubuntu 22.04 under WSL, x86-64. To repeat the network observation, prefix the driver command with `strace -f -qq -e trace=socket,connect -o "$work/network.trace"`. The ordinary trace recorded 32 local Unix stream sockets with failed lookups for the absent `/var/run/nscd/socket` service. The isolated repeat recorded 36 such failures plus 30 local datagram and 30 routing sockets. Neither run opened an IPv4 or IPv6 socket or completed a connection. These observations cover those processes in these two runs only.

**One operator staged both trials.** Independent possession of a general archive, independent authentication of the initial evidence, public finality, full world-state execution and recovery of authority to sign remain outside this result. Ordinary receipt responses do not prove which signed transaction caused a receipt. This repair establishes the association only for the prefix it re-executed under the locked local assumptions. If both the receipt and its necessary transaction data are gone, stop with an incomplete history. There is no override, privileged role, wallet operation or deployment here.

For independent review, report the revision, environment, input class, exact checks run, refusals and any mismatch. Keep the private records, transaction bodies, identifiers and network traces offline. See [the open review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73).
