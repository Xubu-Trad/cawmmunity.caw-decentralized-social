# Recover from proof files held by different readers

A reader who already has receipt history can now use ordinary storage proofs from another holder, even when the holders split the requests differently. They can finish after the first source has disappeared. This is a **local, read-only experiment on the funded username layout**. It does not establish real custody, authenticate the initial checkpoint or authorize a transaction.

[See the four balances and authorship checks](CONTINUATION.md) · [Two heights](results/adopt-two.json) · [Four heights](results/adopt-four.json) · [Reader](adopt.mjs) · [Failure tests](adopt.test.mjs)

## Reproduce without contacting a service

On Linux with Node 24.20, start in the repository root. The short run needs only the checked-in invented records. No secret, service endpoint, wallet or network permission is needed.

```bash
set -euo pipefail
umask 077
d=release/sepolia/replay/block-range
l="$d/logbook"
work=$(mktemp -d)
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs
node "$l/adopt-check.mjs" > "$work/two.json"
cmp "$work/two.json" "$l/results/adopt-two.json"
```

For the history after transfer, use the [pinned EELS installation](../eels/README.md) and its two environment variables. Only the invented inputs are built with EELS. The import and account reads run without Python or a proof server.

```bash
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$l/invented.py" "$work/later" --extended
node "$l/adopt-check.mjs" --extended "$work/later" > "$work/four.json"
cmp "$work/four.json" "$l/results/adopt-four.json"
sha256sum "$work/four.json"
```

Expected SHA-256 for the longer run is `5fd439333bf00e2aa40d076a64f2d8c64c2d0c6ceb8b7241cf883fca0ab223d7`. The combined state and logbook suite passed 158 tests on this revision. A second run from newly generated inputs matched the first. A separate Linux trace following the child processes during the four-height import recorded no socket or connect calls. Trace files can contain private local information. Keep them off public issue threads.

| Four-height exercise | Observation |
| --- | --- |
| Block heights 11 through 14, both input orders | 8 restarts after forced process termination |
| Disjoint files | 12 proved slots per file, 24 checked in each completed read |
| Proof groupings | 5 packets rebuilt per view, no known slot requested again |
| Partial or missing materialized data | 16 refused reads with no account output |
| Both provider copies gone | 16 successful private reads, results unchanged by input order |
| New holder after the transfer | Deposit, publishing fee, withdrawal, original writer and new writer checked |

[The harness](adopt-check.mjs) creates two disjoint sources in private temporary storage. It changes grouping, order and RPC IDs and delivers some reward proofs early. It kills only its own importer once a piece appears, then retries the import. It removes the first archive and its receipt source before completing with the other half. It also discards the generated packets, checks that reading fails, and rebuilds them without any provider. Finally it removes the loose pieces, chooses each name locally and checks the saved results, including prior cursors, against the uninterrupted history. A process interruption tests restart behavior. It cannot establish power-loss durability on every filesystem.

## Use an existing local copy of this layout

First authenticate the end header, program commitment, [role ordering and storage layout](../state/HOLDINGS.md) independently of the provider. Use the same five arguments as [the ordinary collector](GATHER.md). A digest or chain ID accompanying an archive does not satisfy that requirement. Use a reader-owned, trusted POSIX parent directory, private files and fresh output paths. Stop any builder service. Retain the [receipt history](RETENTION.md) before attempting a proof import. The storage files accept newline-delimited, ordinary `eth_getProof` results or successful JSON-RPC 2.0 replies at the chosen point. Never send account names, key material or private records to another party.

```bash
umask 077
pin=("$POINT" "$END" "$TIP" "$BINDING" "$ROLES")
dest="$HOLD/received"
node "$l/adopt.mjs" --join "$dest" "${pin[@]}" "$HOLD/history-A" "$HOLD/history-B" -- "$HOLD/first.ndjson" "$HOLD/other.ndjson"
```

The first join needs enough receipt history to verify the chain. Up to three retained history directories and 32 input files can be combined. The importer checks all answers, including duplicates, before adding new proof pieces. A proved zero is different from a missing answer. The usual bounds apply, including 8 MiB per file, 16 MiB combined and 512 records. History and proof pieces are kept separately. A damaged installed record is never silently replaced. A failed join may still retain valid inputs for a future attempt. Exit 2 with an empty standard output means **INCOMPLETE**. Treat it as a refusal, including when an attempted repair was malformed.

To see only the next missing requests after a partial join, redirect the plan to a private file. It covers the receipt-known population. Slot positions, roles and timing can disclose activity. Do not publish the plan. Verify independently acquired answers at the same point in the next join. If all parts remain and only the final packets are missing, omit the paths after `--` in that join.

```bash
node "$l/adopt.mjs" --plan "$dest" "${pin[@]}" > "$HOLD/wanted.ndjson"
node "$l/adopt.mjs" --join "$dest" "${pin[@]}" -- "$HOLD/more.ndjson"
```

A successful join reopens the result. Stop all outside services and use the normal reader to make the private choice. Supply an earlier cursor after a second `--` when checking continuity. Never use an incomplete output.

```bash
node "$l/gather.mjs" --check "${pin[@]}" "$dest/history" -- "$dest/proofs-$POINT"
node "$l/gather.mjs" --read "${pin[@]}" "$dest/history" -- "$dest/proofs-$POINT" \
  < "$HOLD/chosen-name" > "$HOLD/view.json"
```

No special signer, operator permission, registry, endpoint, proxy or new contract is added. Neither the trial nor the proof files recover keys or DMs. Missing histories still need a surviving copy. The experiment checks recovered receipt events against state, without claiming transaction inclusion, sender authentication, execution replay or public finality. Both files in the reproduction were made by one operator. Separately held original funded history with independently authenticated pins remains **NOT RUN**. Please report only revision, versions, aggregate results, mismatches and omitted checks. Keep addresses of private services, names, raw evidence and paths private.
