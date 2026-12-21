# Compare the starting point before opening an archive

Two operators can compare the roots from their own synchronized Sepolia nodes before either opens a CAW history. The [offline reader](observers.mjs) requires the two local captures, the pinned execution-source policy and observation, the pinned third-source policy and header, and the exact first signed update. This step needs no period history, saved CAW account results, website, key or blockchain write.

Use [the combined reader](LINEAGE.md) to carry these inputs into renewal without copying the new slot and root by hand. The separate command below is useful when neither operator has opened the history yet.

## Collect independently

1. Pick the operators, clients and time references independently of the archive. Record how each node obtained its starting trust, how each execution client syncs and any shared upstream. Each operator should know which beacon process they control. Capture using [the local-only command](RENEWAL.md#ask-a-different-operator-to-start-from-their-own-client) on their respective computers.
2. Choose an occupied finalized boundary. Take the two observations a few seconds apart during the same finality interval. Exchange the bounded header and status files privately, with fingerprints confirmed over an independently authenticated channel. Keep addresses, logs and machine details private. Neither file should be supplied by the CAW archive. Record which party supplied each fingerprint and how you confirmed it.
3. Begin the [pinned collection](README.md#starting-a-new-observation) within two minutes after **each** observation. Retain the exact first signed update for that finalized boundary. A later signed descendant may work for the long path, but it cannot stand in for this first check. If finality advances before the samples line up, record the missed window. Repeat from the start at a new boundary. Keep the results from each window separate.
4. Disconnect from the network. Each operator should independently run this from the `corroborate` directory after checking the configuration and all fingerprints. The first four arguments identify the captures and their separately known SHA-256 values. The remaining pairs are the execution policy, execution observation, third-source policy, third-source header and first signed update.

```bash
set -euo pipefail
umask 077
set -C
node origin/observers.mjs current "$A" "$PIN_A" "$B" "$PIN_B" \
  "$POLICY" "$P" "$OBS" "$O" "$DIRECT" "$D" "$HDR" "$H" "$FIRST" "$EARLY" \
  > "$OUT/pre-archive.json"
```

A nonzero exit or empty result is a stop. On success compare the two outputs, accounting for the clock fields. The ordering of the two captures has no effect. Keep the exact **slot and root** and both fingerprints separately from the history. Use those values for the caller pin arguments of [bind.mjs](README.md#starting-a-new-observation) and for [renewal](RENEWAL.md#renew-an-independently-held-observation). Retain the first signed update and the comparison alongside the subsequent report. Check that the caller pin matched and the current window remained open through the end of the long replay. Never substitute two dashes for missing observations. The pre-archive output cannot replace a renewal receipt or authorize an account.

## Failure conditions and evidence

Both nodes must agree on the recomputed SSZ roots at the lookback and finalized slots. The reader checks the Sepolia network and node status for each sample, verifies the execution-state proof and third header, then verifies the exact signed header and its execution block. A different head, the same file twice, identical sample times, lost pins or expired current input yield no result. Identical timestamps from honest nodes are possible. In that case repeat with staggered samples. No automatic fallback selects one party.

For a historical comparison use `historical` in place of `current`. A historical result has no freshness claim. [Repeat the tests](observers.test.mjs) with `node --test origin/observers.test.mjs`. The fixture uses the real Sepolia signatures for finalized slot 11,839,680, execution block 12,379,341, with two **simulated** local observations a second apart. That simulation deliberately illustrates the limit of this check. Anyone with the header can alter the claimed time and produce a second consistent file. Agreement proves neither operator identity nor independent custody. An actual two-operator observation and a fresh long replay by a separately operated client remain **NOT RUN**.

Report the code revision, network, actual acquisition and verification times, client versions, bootstrap provenance, shared dependencies, selected public slot and root, exact finalized height, age at completion, rotation count if replayed and earliest disagreement. Keep any personal, private or identifying material out of the report.
