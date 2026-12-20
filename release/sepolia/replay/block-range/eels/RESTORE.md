# Rebuild a missing owner proof from earlier transactions

**Missing the receipts too?** [Rebuild the name, accounting and public activity from ordinary headers, transaction groups and four program account proofs](REBUILD.md).

[Selective reader](proof-repair.mjs) · [Python replay](replay_slots.py) · [Restricted Linux run](offline-job.mjs) · [Public reader tests](proof-repair.test.mjs) · [Public replay tests](test_replay_slots.py) · [Local comparison](check-proof-repair.mjs)

A name changes hands. The receipts show the new holder. A previous proof of ownership still exists. The archive that could answer the current storage query has disappeared. Is the old proof, the receipt or the website enough to show a verified balance?

**No.** [Unchanged storage](../logbook/WINDOW.md) can sometimes be reused. The owner changed. A storage proof for the old root cannot stand in for the new owner. If raw transactions and four ordinary program account paths survived, another reader can regenerate the missing path. The recipient still checks that path against the selected block and the externally chosen history. A receipt alone cannot establish the program state.

This is a recovery experiment for **two existing local Cancun histories**. A live website account and a practice wallet carry no rights in either history. Do not submit transactions or use keys. No deployment, new account, privileged user, relay, external address book or operator API is involved.

## How the repair works

1. Start with a separately established local trial, ending block number, ending block hash and binding for four ordered programs. Choose the height to read. Check every header back from the ending hash through the selected height to the fixed local genesis. An agreement with an input hash does not authenticate its origin.
2. Identify nonempty blocks by their transaction commitments. Match unordered raw transaction groups, rejecting unrelated groups and any later nonempty group. Ask only for the missing groups. Planning does no execution. Keep their bytes in their original order within a block.
3. At the selected block require four distinct account paths with **no storage proofs**. The [existing execution reader](independent.py) checks the source lock, recorded program creations, signatures of the already mined transactions, receipt commitments and the four accounts including runtime templates and local storage roots. It executes only through the requested height. No receipt, provider-reported signer, previous state table or reply from the website is required for execution.
4. The worker passes a bounded set of headers, account nodes and hashed storage positions in memory to the local projector. It omits the post collection. It does not receive the reader’s requests. After the program binding and all four roots agree, the [projector](../state/project.mjs) constructs paths for only the requested slots. A separate [receiving check](../state/account.mjs) opens them again. A complete response is installed once in the private job. No partial result is presented as a balance.
5. Feed the returned paths into the existing [inventory check](../logbook/inventory.mjs). Check every known name against the receipt ledger, including the current owner, epoch, funds, stake, earnings, pending rewards and escrow totals. If proved stake calls for a second round, make another local selection. Repeating the full replay costs more time but avoids trusting a persisted storage cache.

**Keep the inputs local.** Path selections can reveal which name you care about. The replay processes historical public transactions, including the content of posts. A sparse response can still reveal account and trie data. Keep the raw groups, files, stdout and disk traces private. Use a trusted user account, trusted local disk with hard links and directory sync, private temporary space, a known interpreter, pinned source and a clean environment.


## Repeat the public checks

Use a fresh checkout with LF endings, Linux, Node 24.20 and [the pinned execution specifications setup](../../diverse/eels/README.md). Set `CAW_EELS_PYTHON` and `CAW_EELS_SOURCE` to the absolute paths for the trusted interpreter and the pinned source directory. The short JavaScript tests only need the checkout and Node. Run the following from the repository root.

```bash
set -euo pipefail
umask 077
ulimit -c 0
d=release/sepolia/replay/block-range
e="$d/eels"
l="$d/logbook"
work=$(mktemp -d)
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
python_reader() {
  "$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$@"
}
node --test "$e/proof-repair.test.mjs"
python_reader "$e/test_replay_slots.py"
python_reader "$e/check_slot_boundary.py"
python_reader "$e/check_slot_boundary.py" --isolated
python_reader "$l/invented.py" "$work/later" --extended
CAW_INVENTED_LATER="$work/later" node --test "$e/proof-repair.test.mjs"
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs "$e/proof-repair.test.mjs"
for file in "$e"/test_*.py; do python_reader "$file"; done
```

The [public command-line check](check_slot_boundary.py) requires no original holder. It identifies the missing body at block 3, refuses a later one, returns the same plan after an interruption, locates all required groups, then refuses both output formats when the supplied accounts belong to a different history. Failure of Linux isolation is an incomplete test. Keep its status distinct from the ordinary run.

The supplied [invented captures](../logbook/example/) have storage tables for heights 11 and 12. The generator creates a **different** trial with an alternate transfer recipient, a deposit, another post and a withdrawal. Its stored heights are 11 to 14. Do not combine the shared heights. These check projection, single-slot removal, cross-height refusals and inventory verification. The Python tests cover account paths, planning, pins and missing or inconsistent data. The example transactions are **not executable histories**. The public test uses the existing table as a control, so it cannot demonstrate execution of the original private trials.

## Use separately held inputs

Choose a new private directory for each round. Use the [receipt and header input conventions](GAPS.md) for the locked local program set. An untrusted provider should supply only data. Never let it set the program lock, requested positions, executable paths or command line. The normal reader does not contact the provider. The isolated runner requires Linux user namespaces, the documented interpreter layout, Bubblewrap and the standard x86-64 Ubuntu library paths. Failure to establish those restrictions is a failed isolated check.

| Private job file | Required contents |
| --- | --- |
| `incoming/headers.ndjson` | One hash-only ordinary header response per block from 1 to the independently chosen ending height. Transactions can be empty here. |
| `incoming/part-1.ndjson`, etc. | Unordered transaction groups. Each line holds one already mined type-2 transaction in lowercase 0x form, an array in block order, or a successful JSON-RPC response with that result. Up to 64 files, 40 MiB total. Do not include later bodies. |
| `incoming/accounts.ndjson` | Four ordinary account responses for the chosen height. Require address, balance, codeHash, nonce, storageHash, accountProof and empty storageProof. No slot values or extra account fields. |
| `queries.ndjson` | Local requests produced by the existing inventory or holding planner. At most 16 distinct requests of 16 complete 32-byte keys apiece. Each uses a numeric ID, a specific block hash and requireCanonical=true. |
| `answer.ndjson` | New private output. Never precreate. Keep successful responses for the receiving reader. |

Keep the job and incoming directories owned by your local user with mode 0700. Use 0600 regular files without links. Use a new job after interruption. Never use a temporary output as a verified record.


This example uses the old trial’s explicit storage format for the inventory. Set `P`, `N`, `TIP`, `BINDING` independently. Supply `INPUT` containing headers.ndjson, accounts.ndjson and the part files listed above, and `LEDGER` containing the retained ordinary headers, receipts and ending account paths for the receipt reader. For an existing incomplete selection, initialize `proofs` with the absolute paths to the other verified responses. Do not put a storage table in either input. The Linux wrapper gives the Node reader a private job and selected runtime files. The inner Python worker gets a read-only view with only the incoming data, locked build and required interpreter files. Both check for an isolated network and absent reference files.

```bash
pins=("$P" "$N" "$TIP" "$BINDING")
history=("$LEDGER/blocks.ndjson" "$LEDGER/receipts.ndjson" "$LEDGER/proofs.ndjson")
proofs=()
job() {
  dir=$(mktemp -d "$work/job.XXXXXXXX")
  mkdir -m 700 "$dir/incoming"
  for f in "$INPUT"/{headers,accounts}.ndjson "$INPUT"/part-*.ndjson; do
    install -m 600 "$f" "$dir/incoming/"
  done
}
job
node "$e/offline-job.mjs" --plan "$dir" "${pins[@]}" > "$work/plan.json"
# If missing is nonempty, locate those groups before continuing.
node -e 'if (require(process.argv[1]).missing.length) process.exit(2)' "$work/plan.json"
for round in 1 2 3; do
  job
  node "$l/inventory.mjs" trial-plan "${pins[@]}" "${history[@]}" -- "${proofs[@]}" > "$dir/queries.ndjson"
  if [[ ! -s "$dir/queries.ndjson" ]]; then break; fi
  node "$e/offline-job.mjs" --trial-answer "$dir" "${pins[@]}" > "$work/round-$round.json"
  proofs+=("$dir/answer.ndjson")
done
node "$l/inventory.mjs" trial-check "${pins[@]}" "${history[@]}" -- "${proofs[@]}"
```

Choose `--answer` for ordinary paths. This is the mode used to recover the owner proof. The output is the sequence of proof results for the receiver, grouped by program and slot, without JSON-RPC IDs. The local EVM retained some zero leaves. A batch containing one stops in ordinary mode. The explicit `--trial-answer` path preserves the `local-zero-v1` tag accepted only by the existing local trial reader. Never reinterpret a malformed or absent record as a zero. The general Ethereum verifier is unchanged. An empty plan establishes only coverage. A successful selection is only proof of those queried slots.

For an ordinary local process on trusted private files, use `proof-repair.mjs` instead of `offline-job.mjs`. This is a distinct observation without operating-system isolation. Do not downgrade automatically on a failure. The upper bounds are 4,096 local blocks, 16 MiB of reconstructed block bytes and 8 MiB per internal frame and private reply. Large batches or unsupported histories must be handled separately.


The proof command reports **0** for a complete plan or answer, **2** for a refused input and **3** for an interrupted worker or unavailable runtime. A timeout, termination, missing executable or nonempty failed child output cannot count as the expected rejection of a bad proof. A broken runtime can also stop outside this interface. Check status before using any output, then recheck the result at the receiver. The wrapper distinguishes an input it could not stage from a refusal returned by the worker.

## Repeat the two local comparisons

The [driver](check-proof-repair.mjs) requires prior custody of the two private captures. Prepare the four inputs under the [local trial procedure](GAPS.md#local-trial-procedure). The driver reads the original to set up each omission and check the answer after verification. The worker receives no storage table, receipt, selected name or earlier answer. At 97 the driver extracts just the four **account** paths from the earlier capture. At 170 it uses the four ordinary held responses. This is one operator simulating loss of access to a provider.

```bash
node "$e/check-proof-repair.mjs" "$HELD" "$FIRST" "$SECOND" "$STATE" > "$work/checked.json"
node "$e/check-proof-repair.mjs" --isolated "$HELD" "$FIRST" "$SECOND" "$STATE" > "$work/isolated.json"
cmp "$work/checked.json" "$e/results/repair.json"
cmp "$work/isolated.json" "$e/results/repair-isolated.json"
```

To observe connections, prepend `strace --seccomp-bpf -f -qq -e trace=socket,connect -o "$work/one.trace"` to one command at a time. Use a different private path for each observation. In early runs with full syscall tracing and concurrent replays the 180-second worker limit was reached. We discarded those runs. The original draft could give interruption and data refusal the same exit code. The current tests distinguish them. Reducing tracing overhead kept the original deadline and evidence requirements in place. The short public example ships captures 11 and 12. An initial test assumed four. Use the separate generator above for the four-height case.

## What happened on 20 December 2026 UTC

[Ordinary test](results/repair.json) · [Restricted test](results/repair-isolated.json)

Both local histories changed the owner of a funded name at block 20. Stored credit, stake, direct earnings, staking rewards, pending amounts and earlier authorship all survived at the transition. The receiver started a later inventory with no slot replies, collected all the proofs and removed the owner of that name. It refused to finish with the missing owner. It asked for exactly one slot. The ordinary repair returned just that slot. All other proof bytes were retained.

| Per history | Block 97 | Block 170 |
| --- | ---: | ---: |
| Linked headers checked | 170 | 170 |
| Mined transactions used | 25 | 29 |
| Later block bodies used | 0 | 0 |
| Program account paths supplied | 4 | 4 |
| Existing slot paths supplied to replay | 0 | 0 |
| Names checked against the ledger | 2 | 2 |
| Storage paths verified | 24 | 17 |
| Of which retained zero leaves | 2 | 7 |
| Inventory rounds | 2 | 1 |
| Slots needed to repair the missing owner | 1 | 1 |

At all four points the repaired name belonged to the transfer recipient and the complete inventory agreed with the receipt ledger. The byte comparison against the earlier records also matched. A wrong transaction group, foreign program binding, proof from another height, missing transfer and existing destination could not be used to replace the answer. The two earlier-height tests also refused a later group and a damaged link beyond the selected height.

The ordinary and restricted reports match apart from the isolation label. The ordinary trace recorded 84 local Unix sockets and 84 failed connection attempts. The isolated trace recorded 344 Unix and 176 routing sockets, with 168 failed connection attempts. Neither recorded any Internet socket or successful connection. We observed `socket` and `connect` in these processes and their descendants. This observation covers only the listed operations.

At [fd9e927](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/fd9e92728ac8200a655a2733f36c6cf083b3c74c), the Linux checkout passed 189 JavaScript tests and 50 Python tests with Node 24.20.0, Python 3.12.16 and the pinned execution sources. The narrower projection check passed nine tests on the supplied example and eleven in the alternate history. Both command-line modes located the expected gap and returned no proof for the foreign account batch.

**What remains open.** This only checks the four trial programs, the known registration events and the selected positions. It does not prove a full world state or exclude every unknown storage key. No wallet nonce, signing control, private messages, missing external images or website identities were recovered. One operator held both histories and the comparison data. There is no independent authentication of the starting point, external custody, public finality or release decision here.

[Report a repeat or mismatch in the existing review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73). Give the tested revision, input class, isolation mode, software versions, counts, gaps and first failed step. Distinguish the public invented test, a repeat with the earlier inputs and an archive you operated before the outage. Keep names, credentials, raw groups, address and post data, queries, traces and private files out of the report.
