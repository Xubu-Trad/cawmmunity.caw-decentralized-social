# Collect once, choose the name after disconnecting

A request for one account's storage paths may identify that account to an archive, even with no readable username in the request. This small-trial [collector](inventory.mjs) builds one request set for **every username ID observed in the verified receipts** at a height. No name or reading position is accepted by the collector. An offline reader can later switch between the names without making another request.

The archive still learns the trial, height, set of IDs and any missing path. Collecting one batch for a given height does not hide which time period interests the reader. The archive and retained records must remain private. A copy of the same data under a second directory is still one operator.

## Quick reproduction

Use Node 24 and no package install. Keep this exercise separate from any public Ethereum network.

~~~sh
set -euC
umask 077
d=release/sepolia/replay/block-range
l="$d/logbook"
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs
node "$l/inventory-check.mjs" example
~~~

The [CLI regression](inventory.test.mjs) starts a fresh process with each invocation. A receipt inventory and two batches of proofs are sufficient for either invented name. During collection there is no choice file, public address book or full state table on the receiving side. The test harness uses the complete invented frame to simulate an ordinary archive. [Synthesis boundaries](README.md#try-it-from-a-clean-checkout) still apply.

## Operator procedure

1. Obtain the end hash and ordered program commitment from an independent, authenticated source. Keep provenance and the chain identity. Do not infer the right end from the data to be checked. A roll call of archives is no substitute for these anchors.
2. Retain [the complete header, receipt and four terminal program responses](RETENTION.md) from an ordinary archive. Set the paths below. Keep the original builder disconnected. Use the verified end at the first pass. A point earlier than the end still requires every receipt through that end.
3. Generate questions **without selecting a name**. Obtain the corresponding storage proofs from one or more holders under the same block hash. Keep each answer set separate from the request. The following example assumes one retrieval for the principal and a second for reward paths.

~~~sh
node "$l/inventory.mjs" plan "$POINT" "$END" "$TIP" "$BINDING" \
  "$BLOCKS" "$RECEIPTS" "$PROGRAMS" -- >"$WORK/initial.ndjson"
# Give initial.ndjson to the archive. Keep the answers in A.
node "$l/inventory.mjs" plan "$POINT" "$END" "$TIP" "$BINDING" \
  "$BLOCKS" "$RECEIPTS" "$PROGRAMS" -- "$A" >"$WORK/remaining.ndjson"
~~~

A partial reply is allowed. Run `plan` again with the retained answer files after `--`. Requests contain only the gaps at the current stage. The planner uses receipt stake as a hint for the first batch. It checks actual stake before deriving any reward path. If there is no stake, the initial batch can suffice. If an input is invalid, stop and check the selected branch and response. Never relabel a failed proof as a zero or substitute a different block. Use fresh output files on each pass.

4. Empty **successful** planning output means there are no outstanding requests. Run `check` with the entire answer set. Omit `"$B"` if the second response was unnecessary. The result should confirm that the owner, epoch, credit, stake, pending amounts, direct and staking income, wallet token balance and pool totals match the verified receipt reconstruction for every observed ID. The wallet nonce is storage-only. The report has no per-user values.

~~~sh
node "$l/inventory.mjs" check "$POINT" "$END" "$TIP" "$BINDING" \
  "$BLOCKS" "$RECEIPTS" "$PROGRAMS" -- "$A" "$B"
~~~

5. Disconnect from every archive before choosing a name. Retain the original files. Each new name uses **the same response files**. Put the local name on standard input. Use only a previously unused private output file. The first dash below obtains the ordered role list from the four terminal paths subject to the independently held program binding. The second dash indicates there is no prior reading position. An explicitly supplied role file must still match that binding.

~~~sh
node "$l/reconcile.mjs" proofs "$POINT" "$END" "$TIP" "$BINDING" - - \
  "$BLOCKS" "$RECEIPTS" "$PROGRAMS" -- "$A" "$B" <"$CHOICE" >"$WORK/private.json"
~~~

An offline choice is a local read. No signature, recovery key, entitlement to send transactions or private message contents are returned. A missing receipt stops this route. A separate [holdings-only read](../state/HOLDINGS.md) cannot confer complete history.

## Limits and observations

The collector verifies current holdings of receipt-known names. It cannot rule out undisclosed storage entries, prove the absence of other code, authenticate the initial anchors, replay the transactions or prove public finality. It keeps the existing reader's 1,024-position limit, 16 keys per request, 32 storage response files and 16 MiB aggregate storage input. An oversized batch stops. No subset silently substitutes for the whole group. These bounded trials do not establish scalability to a live population. The receipt history itself may be large.

| Check on 17 December 2026 UTC | Block | Basic keys | Reward keys | Missing registration keys repaired | Offline selections | Later queries |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Invented](results/inventory/example.json) | 11 and 12, each | 20 | 4 | 4 | 2 | 0 |
| [Trial A](results/inventory/first.json) and [trial B](results/inventory/second.json) | 97, each | 20 | 4 | 4 | 2 | 0 |
| Same trials | 170, each | 17 | 0 | 4 | 2 | 0 |

Both funded histories had 25 receipts through 97 and 29 through 170. Eight account views matched the earlier execution comparisons. The instrument withheld the whole registry response and obtained only its four positions from the same retained source. The separate local test modes `trial-plan`, `trial-check` and `trial-paths` verify the older EVM's two retained zero entries at 97 and seven at 170. Ordinary Ethereum ingestion rejects the tagged representation. The test files came from one operator who held all full snapshots. Independent operation, external checkpoint authentication and ownership of a matching source remain open.

To compare another retained trial, use the full storage snapshots only on the projector side and prior execution data only for comparison. The aggregate report omits the paths, names and amounts. The [exercise](inventory-check.mjs) makes no network requests.

~~~sh
node "$l/inventory-check.mjs" trial "$TIP" "$BINDING" "$FRAME97" "$FRAME170" \
  "$PRIOR_EXECUTION" "$CONTROL" "$BLOCKS" "$RECEIPTS" "$PROGRAMS"
~~~
