# Verify that the observers and the archive followed one beacon history

The [combined reader](observed.mjs) takes two separately pinned beacon observations. It derives the starting slot and root internally. It verifies the earlier finalized header and the target signature, walks the complete parent sequence and checks the execution ancestor before opening the prior receipt or archive. It then replays the old and new histories and checks age again. There is no argument for overriding the **new** root or omitting a source.

The observations in the supplied exercise are **simulated using recorded Sepolia data**. The headers and finality updates are real historical samples. Nobody outside this setup supplied either local observation. A second node operator and a fresh independent measurement remain **NOT RUN**.

## Historical result on 21 December 2026 UTC

Between 00:58:41 and 01:00:23 UTC, a separate read-only collection followed parents using 90 public [header requests by block root](https://github.com/ethereum/beacon-APIs/blob/master/apis/beacon/blocks/header.yaml). The other three headers came from the existing bootstrap and signed updates. The supplied [parent sequence](renewal/parents.json) has SHA-256 `91b2bdf466a0800649fa638ba45dde8d813fdcd31af71f9202cb499248cb0232`.

| Boundary | Beacon slot | Independently reproducible SSZ root |
| --- | ---: | --- |
| Starting header | 11,839,616 | `0x87b96892ed0fbdbdc988a45c6cff86dbf6d297765faeac65931e81e34a107be7` |
| First signed finality | 11,839,680 | `0xc7b30e779efdf8c76386d00a5d1046591305b070fd0d627d902443b8f25aedc5` |
| Later signed finality | 11,839,712 | `0x7efe545ea38c4c3830aa49c5fc15e5cd52341ca6cc4b83005de09956b65a35fc` |

The JavaScript reader follows 92 links backward through 93 headers. The [Python reader](verify-parents.py) builds each five-field SSZ container from scratch and walks forward. Both find four skipped slots. The Python check identifies them as 11,839,629, 11,839,661, 11,839,704 and 11,839,708. Each jump still requires the exact parent hash. The Python reader [refused all 93 single-header omissions](renewal/parent-reader.json). It checks historical shape and ancestry only. The signatures, committees and execution commitments need the separate readers below.

The [combined replay](renewal/observed-test.json) used the same previous timed receipt, retained ten-point history and 35 pinned period files as the [renewal exercise](RENEWAL.md). The exact comparison at 12,379,341 and target at 12,379,371 matched. The offline run ended at 01:12:00 UTC on 21 December 2026 with no active network interface. The 343 Go Ethereum committee transitions include the previously observed period change. There was no new rotation on the last step. The historical inner results matched the previous offline comparison except that the newly supplied, simulated caller pins were now required and matched.

The original window closed at **00:23:12 UTC**. Collecting additional parent headers later cannot refresh it. The published test recording is ineligible for live onboarding. A file cannot attest the provider's identity, operator independence, storage control or trustworthy time. No release, signing or real-fund operation is enabled.

## Reproduce the checks

From the repository root, the parent comparison needs only Python 3.10 or newer and the standard cmp utility. Without the period archive, stop after the focused Node tests and report the long replay as **NOT RUN**. Use the [locked environment](README.md#offline-reproduction) for Node and Go. All these checks can run disconnected.

```bash
set -euo pipefail
umask 077
base=release/sepolia/replay/corroborate/origin
python3 -I -B "$base/verify-parents.py" | cmp - "$base/renewal/parent-reader.json"
node --test "$base/observed.test.mjs"
# Only with an independently retained archive and HISTORY set to its absolute path
test -d "$HISTORY"
out=$(mktemp -d)
bash "$base/replay-renewal.sh" observed-fixture > "$out/checked.json"
cmp "$out/checked.json" "$base/renewal/observed-test.json"
```

The [controlled tests](observed.test.mjs) cover gaps, same-height replacements, changed roots and policies, a missing observer, omission of the original finalized boundary, an expired check after replay and a backward clock. A bad parent chain is refused even if the prior archive inputs are absent. CLI failures return no comparison bytes. With the real clock at 01:08 UTC, two [fresh negative runs](renewal/parent-refusals.json) used simulated observer captures and no archive. The current attempt refused the expired sample. The historical attempt removed an intermediate parent and recomputed the input file digest. It refused the broken link even with a matching digest. Both processes exited 2 with empty standard output.

## Use two real operators for a new observation

1. Follow [the independent collection procedure](OBSERVERS.md#collect-independently). Both operators acquire and preserve their own files, clocks and source provenance. Fingerprints must come from authenticated channels separate from the archive. Record any common provider, initial sync source or network dependency. A single person can generate two files that agree.
2. Keep the first signed finality update for the exact observed boundary. Obtain the [later update](README.md#starting-a-new-observation) for the same starting point and signed tip as the continued history. Keep the ten ordered path and digest arguments for each of the previous and new observations in `previousInputs` and `newInputs` as in the [renewal procedure](RENEWAL.md). The last pair in `newInputs` must identify the later update. Use the first proof for both only when the signed head is the same.
3. Acquire a parent sequence before disconnecting. The optional online tool reads public headers only. It makes one request at a time to the selected pinned peer. Its output alone is unauthenticated. An operator can instead supply an independently retained JSON sequence in [the same format](renewal/parents.json), newest to oldest. The current limit is 192 slots and 128 KiB. Stop on provider, timing, policy or data errors. Do not shorten the chain to make a check pass.

From the `corroborate` directory, choose fresh private paths and use the independently checked header policy and its digest. If making an online collection, keep the reported digest as `PARENTS_PIN`. The parent headers need no trust for finality because the offline reader authenticates the links against separately confirmed endpoints.

```bash
set -euo pipefail
umask 077
set -C
node origin/lineage.mjs --online "$DIRECT" "$D" "$FIRST" "$EARLY" \
  "$LATER" "$F" "$PARENTS"
```

On an offline machine reopen the exact sources, previous receipt and [continuation arrays](RENEWAL.md). The previous slot and root arguments must reproduce the old result. The legacy pair of dashes is valid only where the earlier receipt recorded no caller root. Missing captures for the current step always stop the run.

```bash
set -euo pipefail
umask 077
set -C
node origin/observed.mjs current "$A" "$PIN_A" "$B" "$PIN_B" \
  "$FIRST" "$EARLY" "$PARENTS" "$PARENTS_PIN" "$OLD_RECEIPT" "$OLD_DIGEST" \
  "${previousInputs[@]}" "$PREVIOUS_SLOT" "$PREVIOUS_ROOT" \
  "${newInputs[@]}" "$COUNT" tenderly "${retained[@]}" > "$OUT/observed.json"
```

Accept only a successful nonempty comparison. Store the complete report, both observation digests, policy choices, source records and cutoff independently. For the next renewal the inner receipt is `renewal.accepted`. Only a fresh check with real operators can supply that record. The previous receipt comparison does not reopen older observers' identities. Use the combined reader each time the two-observer policy is required. The earlier tools remain available for weaker historical comparisons.

Report the revision, observed slot and root, actual times and age at completion, client versions, first mismatch, transitions, how the independent references were obtained, and any shared upstream. Keep private account and server details out of the report.
