# When the first checkpoint expires

A new checkpoint cannot extend the life of the previous one by changing a timestamp. The [renewal reader](renew.mjs) replays the older history under its original constraints, validates another observation through both verification paths, and requires the **next** continuation to descend from the exact last checkpoint. The old receipt must have been pinned outside the archive when it was still recent. Its hash is a constraint, never a substitute for opening the proofs.

For a new attempt with two separate synced nodes, [reopen their exact observations and every intervening beacon parent](LINEAGE.md) as part of renewal. That stronger route takes no caller override for the new slot or root.

## Observed on public Sepolia

| Measurement | First observation | Subsequent observation |
| --- | ---: | ---: |
| Starting beacon slot | 11,839,200 | 11,839,616 |
| Finalized execution height supplying the starting root | 12,378,943 | 12,379,341 |
| Matching signed beacon slot | 11,839,296 | 11,839,712 |
| Matching execution block | 12,378,975 | 12,379,371 |
| Included checkpoints | 9 | 10 |
| Last acceptable UTC second under this local policy | Dec 20 23:00:00 | Dec 21 00:23:12 |

Both are 2026 observations. The retained [starting header](renewal/header.json) has root `0x87b96892ed0fbdbdc988a45c6cff86dbf6d297765faeac65931e81e34a107be7`. The two [execution providers](origins.json) returned the same finalized header. The [state proof](renewal/origin.json) under that header bound the beacon root and its timestamp. The separately pinned [beacon service](header-source.json) confirmed the same root. Neither a CAW archive nor its filenames choose it.

The first [signed update](renewal/short.json) matched block 12,379,341. It could not replace the [later update](renewal/later.json) in the comparison with [step ten](renewal/ten/choice.json). The later update showed **485 of 512** participants at signature slot 11,839,777. This time 30 execution heights separate the two updates. A history proof under the later state linked the earlier execution block. The old path independently checked 343 committee transitions in Go Ethereum and reached the same beacon and execution head. Steps nine and ten stayed in period 1445. The [existing transition test](origin.test.mjs) uses step eight across periods 1444 and 1445.

* On 20 December at 23:00:14 UTC the first checkpoint was already refused in current mode. It was expired before the second acquisition.
* On 21 December at 00:04:11 UTC the [second standalone comparison](renewal/when-recent.json) completed disconnected with 1,141 seconds left.
* At 00:10:42 UTC a fresh disconnected process completed [the renewal](renewal/renewed.json) with 750 seconds left. After 00:23:12 UTC only [historical reproduction](renewal/historical.json) is supported for that input. The one-hour limit is the project's test policy. It is not an Ethereum consensus constant.
* At 00:24:54 UTC, [a fresh disconnected attempt](renewal/refused-expired.json) in current mode refused the same second observation 102 seconds after its limit. The command exited 2 and wrote zero bytes to standard output. The saved historical result cannot reset the clock.

**Limits.** The records can demonstrate correspondence between these histories. They cannot prove who operated each service, that these TLS observations happened independently or that our clock was accurate. PublicNode participates on both routes. The archived observation did not use a separately operated local node. No CAW execution, deployment, authority, real balance or wallet action follows from this. Initial trust and independent custody remain open.

## Reproduce after disconnection

Use the [same locked dependencies and 35 period files](README.md#offline-reproduction) as for the ninth checkpoint. From the repository root with `HISTORY` set to the absolute directory you independently retained, run on a machine without external networking. Loopback is needed only for the local client transport test.

```bash
set -eu
base=release/sepolia/replay/corroborate
result=$(mktemp -d)
node --test "$base"/origin/*.test.mjs
bash "$base"/origin/replay-renewal.sh > "$result/history.json"
cmp "$result/history.json" "$base"/origin/renewal/historical.json
bash "$base"/origin/replay-renewal.sh operator-fixture > "$result/simulation.json"
cmp "$result/simulation.json" "$base"/origin/renewal/operator-test.json
```

The [pinned script](replay-renewal.sh) selects the records explicitly. It never searches for a newest file. Its normal mode can only emit a historical result. It reconstructs the previous timed result except for the fields that depend on the clock. The new [tests](renew.test.mjs) reject a modified receipt, older root, wrong policy, skipped checkpoint, altered order, lost caller pin, inconsistent period count and expiry during verification.

The final offline run ended at 00:35:59 UTC on 21 December. The historical output had SHA-256 `c2f4f12a852ee5ea9a7b706a34570ab1d7022da53ab287b9225e72208d366ca8`. Every field agreed after accounting for the scope, current-check flag, clock and remaining lifetime. An earlier launcher run was discarded after the script changed during execution. A second attempt piped through standard input failed to locate the working directory. The command above uses the file directly.

### Renew an independently held observation

From the `corroborate` directory prepare two arrays using the inputs described in [the acquisition procedure](README.md#starting-a-new-observation). Each array has the same ten filename and digest arguments as `fresh` in the pinned script. Retain the previous timed **inner result** and a separately trusted SHA-256 digest of the exact bytes. For a first renewal this is the original standalone output of `bind.mjs current`. For another update, extract and save the accepted inner object as shown below. Do not use the outer renewal envelope as a receipt.

```bash
set -euo pipefail
umask 077
set -C
node origin/renew.mjs current "$OLD_RECEIPT" "$OLD_DIGEST" \
  "${previousInputs[@]}" "$PREVIOUS_SLOT" "$PREVIOUS_ROOT" \
  "${newInputs[@]}" "$SLOT" "$ROOT" "$COUNT" tenderly "${retained[@]}" > "$OUT/compared.json"
node -e 'const x=JSON.parse(require("fs").readFileSync(0))
  if(!x.currentChecks||x.accepted.scope!=="RECENT_RELATIVE_TO_EXTERNAL_PINS")process.exit(2)
  console.log(JSON.stringify(x.accepted,null,2))' < "$OUT/compared.json" > "$OUT/accepted.json"
sha256sum "$OUT/accepted.json"
```

Use a new output directory and keep only successful, nonempty outcomes. Store the digest separately. The retained sequence includes the new triple. The expected count increases by exactly one and must stay within the existing 16-point limit. The previous receipt must replay under that same prefix. The new root must be ahead of the earlier signed head and acquired after the previous check. Neither policy may change in this operation. Replacing a source or rotating a TLS key requires fresh independent review. An optional caller root, once supplied, cannot be dropped. Two dashes in place of a slot and root mean that a comparison to your own node is missing. They do not establish independent trust.

## Ask a different operator to start from their own client

For a planned trial with two participants, [check both observers](OBSERVERS.md) before reading the long history. Preserve the two independent observations and the separately pinned result throughout the trial.

Only an operator who controls a fully synced Sepolia beacon node on their own machine should run the next capture. Independently check the network, consensus client, execution client, clock and upstream trust source. Keep the port private. No public access, token, validator key or signing is required. The [client reader](operator.mjs) accepts a single explicitly chosen IPv4 loopback port from 1024 to 65535 and a fresh private path. It never scans ports or accepts a URL supplied by the archive.

1. Before requesting an external observation, capture the local headers in the `corroborate` directory.

```bash
node origin/operator.mjs --local-beacon "$PORT" "$OUT/local.json"
```

2. Record the local observation digest `LOCAL_PIN`, selected slot and root outside the archive. Start the [two-source collection](README.md#starting-a-new-observation) within 120 seconds of completing this capture. Acquire the third header and an immediate exact signed update with `follow.mjs` at that finality boundary. Keep that update as `first.json` with digest `EARLY`. If finality has moved or the earlier block is unavailable, stop and record the disagreement. Do not relax the check or switch to a different origin on failure.
3. Obtain the retained long path and an update for its exact signed head. This may be later than the first update. Verify the signed head, ancestry and private local comparison together. Use ten input arguments in `newInputs` and the independently expected count and steps. This operation reads files only.

```bash
node origin/operator.mjs current "$OUT/local.json" "$LOCAL_PIN" "$OUT/first.json" "$EARLY" \
  "${newInputs[@]}" "$COUNT" tenderly "${retained[@]}"
```

4. The caller-selected starting root goes directly into the ordinary binding check. The first signed observation must also match the local finalized header and the exact execution height. Use the same local slot and root in renewal. Preserve both outcomes. A receipt without the local comparison cannot establish that your client was consulted.

The reader checks [sync status](https://github.com/ethereum/beacon-APIs/blob/master/apis/node/syncing.yaml) on both sides of the lookup and independently reconstructs both [header roots](https://github.com/ethereum/beacon-APIs/blob/master/apis/beacon/blocks/header.yaml). This policy requires Sepolia genesis, stable finalized headers, a local head no more than 96 seconds behind, zero sync distance, no optimistic state, an online execution client and a completed local sample in at most 45 seconds. Timeouts, stale headers and conflicts do not produce a usable result. A malicious local service can lie about its identity or status. Trust in the selected local process and its original synchronization source remains the reviewer's responsibility.

The [operator fixture](operator-fixture.mjs) simulates the local client using observed header fields and invented sync responses. Its local proposer signature field is deliberately inert. The separate signed finality observations are checked. The [fixture result](renewal/operator-test.json) can test code paths only. A genuine independent node and a separately held history are **NOT RUN** here. Return the revision, independent source selection and control, observation times, age at completion, committee transitions, agreement or first refusal and whether the builder was unreachable. Do not post connection details or anything from a private account.
