# Recover a funded profile after losing a proof source

The reader brings two kinds of evidence together. The receipts tell us which usernames exist, how balances changed and who wrote each post. Separate account and storage proofs tell us who holds each name and what it carries at the selected block. **Disagreement anywhere stops the whole read**, even when the name being requested appears unaffected.

This is a read-only tool for the funded local experiments. The public Journal, production identities, wallet keys, private messages, real funds and protocol deployment are outside this check. No CAW account on public Sepolia is claimed.

[Continue after the transfer](CONTINUATION.md) to check a new post, wallet deposits, withdrawals, and interrupted private reads at four heights.

[Recover from existing proof files](ADOPTION.md) when two holders have different parts of the same inventory and the original service is offline.

## What the interruption tests do

The [runnable exercise](gather-check.mjs) uses the invented 12-block chain. Separate receipt sources return disjoint records. After those sources stop, the test starts a local Go fixture built with Geth. It interrupts its own collector with SIGKILL after two storage proofs have reached disk, then stops that fixture. A second instance has only the remaining two role tables. It handles three further proof requests, including the second round for pending earnings. The first directory must remain byte-for-byte unchanged.

At each height, neither half of the receipt history nor either partial storage directory can answer alone. Four failed reads are expected. After all providers stop, fresh processes check both names in both directory orders, with 24 storage slots per height. They compare holdings, wallet nonce, custody, posts and a private prior cursor to the held-back local controls. The owner changes from block 11 to 12. Credit, stake, earned income, pending and accumulated rewards stay with the name. The post still identifies its original writer.

[Aggregate result](results/gather.json) · [Focused tests](gather.test.mjs) · [How the history is rebuilt](RECONCILIATION.md)

One test deliberately commits to earlier ownership while keeping a later transfer receipt. The individual proofs are valid under that invented header. Both names must be refused because the history and state disagree.

## Repeat with invented data

Linux, Node 24 with disposable temporary directories, Go 1.27.5 and the locked Go modules in the local cache. Run at the repository root. These commands create a private temporary folder, run only loopback fixtures and leave the result for comparison.

```bash
set -eu
umask 077
d=release/sepolia/replay/block-range
l="$d/logbook"
bin=$(mktemp -d)
export GOTOOLCHAIN=local GOPROXY=off GOSUMDB=off GOWORK=off
(cd release/sepolia/replay/geth && go build -mod=readonly -o "$bin/ordinary" ../block-range/state/testdata/ordinary.go)
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs
node "$l/gather-check.mjs" "$bin/ordinary" > "$bin/repeat.json"
cmp "$bin/repeat.json" "$l/results/gather.json"
```

On 20 December 2026 the full state and history suite passed 149 tests on Linux with no skips. Three captures of this exercise produced identical aggregate results. The earlier 148-test run preceded the contradictory owner test.

## With matching archives you already operate

Independently authenticate the end height, its hash, program binding, [ordered roles and layout](../state/HOLDINGS.md). The reader uses only the supported experiment layout. A URL, a chain ID, a cache marker or a digest supplied alongside the files cannot supply this trust. Use private local directories on a filesystem that supports directory synchronization. Keep the caller's pins, role file and previous cursor separately.

1. Follow [history retention](RETENTION.md) to keep block headers, receipts and program proofs. The example uses two directories. A single complete directory also works. Stop the builder and the history services.
2. Use the same pins throughout this read. Set `POINT` to the block of interest, `END` to the authenticated end, `TIP` to its hash and `BINDING` to the ordered program commitment. Set `ROLES` to the role file. Set `HOLD` to a private directory. Set `first` and `other` to local, reader-chosen `http://127.0.0.1:PORT` archives of that lineage. Only the public RPC methods for chain ID and state proofs are sent to those two sources. The site and the archive do not receive a typed name.
3. The first storage directory is writable only in fill mode. The rest are read-only. After a failed or interrupted fill, plan the missing round and start with a separate output directory. Do not mix the holdings-only directory format with this one.

```bash
pin=("$POINT" "$END" "$TIP" "$BINDING" "$ROLES")
logs=("$HOLD/history-A" "$HOLD/history-B")
node "$l/gather.mjs" --fill "${pin[@]}" "${logs[@]}" -- "$HOLD/first" -- "$first"
```

After an interruption that saved the first proofs, disconnect that service. If a complete fill already succeeded, proceed directly to the offline check with that directory.

```bash
node "$l/gather.mjs" --plan "${pin[@]}" "${logs[@]}" -- "$HOLD/first" > "$HOLD/missing.ndjson"
copies=("$HOLD/resumed" "$HOLD/first")
node "$l/gather.mjs" --fill "${pin[@]}" "${logs[@]}" -- "${copies[@]}" -- "$other"
```

4. Disconnect all services. Keep the name in a private, one-line input file. The last argument group is optional and accepts only a prior position cursor, never a server. Store the output privately.

```bash
node "$l/gather.mjs" --check "${pin[@]}" "${logs[@]}" -- "${copies[@]}"
node "$l/gather.mjs" --read "${pin[@]}" "${logs[@]}" -- "${copies[@]}" \
  < "$HOLD/chosen-name" > "$HOLD/view.json"
```

A plan only reports missing requests in the current round, never a partial account. Later requests depend on verified results. A successful fill reopens the store without the source. Reads recompute both paths. Keep plans private because slots, timing, roles and heights can reveal the population being checked. Redirect to fresh paths, check the exit status before use, and discard failed outputs. Missing, damaged or conflicting retained records must be investigated.

## Remaining boundaries

- These are two local source processes under one administrator. Independent custody requires a second operator who held the original records before the outage and authenticated the pins separately.
- The combined result covers receipt-known names, available activity and selected slots under the supplied pins. It does not exclude every unobserved storage key, authenticate the initial checkpoint, prove transaction association, replay execution or establish public finality. A read restores no signing authority.
- The reader limits each category of directories and the number of storage services to four, the proof rounds to two, and the total requests to 128. It accepts ordinary verified proofs only. Unsupported nonstandard zero leaves in the [earlier trial fixtures](../state/TRIAL-RPC.md) have no automatic fallback. Holdings-only partial reads still report incomplete history.
