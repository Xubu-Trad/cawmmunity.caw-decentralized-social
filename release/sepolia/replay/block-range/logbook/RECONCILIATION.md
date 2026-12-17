# Match a name's receipt history and account at the same height

If the ledger has reached block 97, compare it with the account at 97. A newer balance alone says nothing about what happened in the intervening blocks. A reader can use an independently held tip at 170 to authenticate the earlier block without importing later earnings into that view.

The [offline reader](reconcile.mjs) combines the [receipt recovery](README.md) and [small proof requests](../state/HOLDINGS.md). The earlier optional [full state comparison](storage.mjs) still needs an entire table and all post bodies. This new operation uses only the selected storage paths, plus the complete receipt history and four end proofs. It checks the account number, holder, ownership epoch, credit, stake, direct income, staking earnings, pending rewards, pool totals, escrow and configured test wallet balance. The wallet nonce has a path but no independent receipt comparison. Text, historical writers and ownership changes come from the receipt reconstruction.

A registration is recorded separately from a later handoff. Each action has its block hash, receipt position and the timestamp from the authenticated header. A late import cannot change the action time. A recipient's lifetime income is checked against the receipt sum. Credit already contains the eligible pending portion. Never sum it with pending or lifetime earnings. A difference stops the reader. There is no deposit guess, balance correction or write.

## Reproduce with invented data

Use Node 24 with no dependency install. From the repository root, run

~~~sh
d=release/sepolia/replay/block-range
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$d"/logbook/*.test.mjs
node "$d/logbook/reconcile-check.mjs" example
~~~

Two separately requested points span a single handoff. A synthetic state and receipt mismatch, wrong height, mismatched program scope, missing registry and receipt gap must stop. A start without a reading position and a local restart with one are covered separately. The positive example before the like reports one new incoming action, then none on repeat.

## Use a different archive

1. Authenticate the local trial’s end hash and ordered program binding outside the archive. Keep the private role pairs. The 12-block invented example and the two 170-block local rehearsals are different lineages. None is a Sepolia deployment.
2. Keep the [ordinary block, receipt and four terminal program responses](RETENTION.md) after stopping the collector. Select a name **after** acquisition. Run the [two-stage request planner](../state/HOLDINGS.md) against that same end and point. A separate source may answer missing keys under the same block hash. Do not give cursors, choices or proof lists to a public service.
3. Run offline against the saved responses. Protect all inputs and outputs. The choice file is one local name. A first read uses `-` for the position file. Include only the proof files actually received on the selected path. Use a new empty output directory.

~~~sh
set -eu
umask 077
l=release/sepolia/replay/block-range/logbook
node "$l/reconcile.mjs" proofs "$POINT" "$END" "$TIP" "$BINDING" "$ROLES" - \
  "$BLOCKS" "$RECEIPTS" "$PROGRAMS" -- "$ROUND1" "$ROUND2" <"$CHOICE" >"$PRIVATE/first.json"
node -e 'const fs=require("node:fs"); const v=JSON.parse(fs.readFileSync(0)); console.log(JSON.stringify(v.position.cursor))' \
  <"$PRIVATE/first.json" >"$PRIVATE/position.json"
node "$l/reconcile.mjs" proofs "$POINT" "$END" "$TIP" "$BINDING" "$ROLES" "$PRIVATE/position.json" \
  "$BLOCKS" "$RECEIPTS" "$PROGRAMS" -- "$ROUND1" "$ROUND2" <"$CHOICE" >"$PRIVATE/repeated.json"
~~~

The position file contains only the version, program commitment, public name hash, last height and last block hash. Even a hash can reveal a guessed name. It is a private local preference. It never supplies a balance. The name and program must match. A repeat yields `UNCHANGED` with zero new incoming actions. An advance on the same branch counts only later actions. A shorter history or changed ancestor requests `REBUILD` and clears old notification state. First load and rebuild give no incremental count. The reader does not mutate an index or make a network request.

## Evidence limits

A valid storage path alone still has status `INCOMPLETE_HISTORY`. A complete join requires receipts through the selected trusted end, including the portion after an earlier displayed point. It never substitutes missing storage with zero or replaces a failed history with a balance. A state proof authenticates a value under a root. If the same root occurs twice, the proof itself cannot distinguish which request returned it. Event positions and the selected header still come from the pinned chain.

The trial header verifier checks a fixed Cancun schedule from the existing profiles. Neither receipt timestamps nor this operation introduce a new deadline, cap, fee, oracle or economic decision. [WD-27’s block-time proposal](https://github.com/GilgameshCaw/Caw/pull/734) and [ledger-position proposal](https://github.com/GilgameshCaw/Caw/pull/735) motivated these recovery checks. This is a local reader for this repository's own trials. It imports no external service, bridge or upstream deployment requirements.

## Observed runs · 17 December 2026 UTC

| Input | Points | Names per point | Retained zero records | Duplicate notices on repeat |
| --- | --- | --- | --- | --- |
| [Invented](results/alignment/example.json) | 11, 12 | 2 | 0, 0 | 0 |
| [Local trial A](results/alignment/first.json) | 97, 170 | 2 | 2, 7 | 0 |
| [Local trial B](results/alignment/second.json) | 97, 170 | 2 | 2, 7 | 0 |

The eight trial views agreed with the earlier execution controls. Neither trial had additional incoming social actions after 97. The invented case supplies the positive notification test. Ordinary state responses worked on the invented data. The local trials required the separate `trial-paths` entry point for explicitly disclosed retained zero leaves. Do not invoke that path automatically. An ordinary response must meet the unmodified Ethereum proof rules.

To repeat the local trial comparison, the instrument needs the full reference inputs as **test oracles** and a source for projecting the selected paths. The actual receiving command above never reads those references. Use a previously completed, disconnected receipt directory and the earlier execution comparison for the same trial.

~~~sh
node "$l/reconcile-check.mjs" trial "$TIP" "$BINDING" "$FRAME97" "$FRAME170" \
  "$PRIOR_EXECUTION" "$l/../eels/results/$TRIAL.json" \
  "$BLOCKS" "$RECEIPTS" "$PROGRAMS"
~~~

Both local holdings and the receipt copies were retained by one operator here. The instrument deliberately withheld the registry responses and restored them from a separate part of the same saved proof set. It used the previously held end and program identities in that environment. These are bounded reproductions. Independent custody, independent tip authentication, public finality and fresh transaction execution remain open. The reader cannot restore signing power or private messages.
