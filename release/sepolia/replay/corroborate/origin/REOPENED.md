# A separately observed head after four committee changes

[Setup and exact test counts](../REVIEW.md) · Install dependencies in `integration/local-console` before opening the checkpoint tests. A missing Go reader leaves the comparison incomplete.

[Recheck the same endpoint from a previously reported root](HELD-CONTINUITY.md) without the 35 original period files. The earlier record is a consistency check only.

Could a returning reader catch a replacement history that disagrees with a recent view they obtained elsewhere? This check makes the earlier view a veto. It still needs a trustworthy source for that view. **The public example is historical. Independent starting trust, independent custody and public activation remain open.**

[Offline reader](aligned.mjs) · [Recovery across the gap](../resume-gap.mjs) · [Public files](reopened/) · [Reproduction script](reopened-example.sh) · [Two-client collection](ADVANCE.md)

**Correction after checking clock uncertainty.** The outside sample was 14 seconds past its signing slot with an assumed 15-second error. The [current reader](ROTATION-FIVE.md#when-can-an-observer-use-a-signed-update) must refuse that sample. Keep both earlier reports as a record of the original run. The separate archive restart and the [five-rotation comparison](ROTATION-FIVE.md) use different evidence.

## What was actually observed

On 25–26 December 2026 UTC, the earlier 13-step archive was reopened and extended. The new reader verifies the retained prefix from its original inputs. It checks the exact previous slot and root, progress, signer quorum, rotation count, chronology and execution links. A jump by itself cannot return a current result. After a gap it needs a fresh paired observation with storage proofs. A second pair here gives the comparison below.

| Observation | Finalized slot | Execution block | What was checked |
| --- | ---: | ---: | --- |
| [14](reopened/fourteen/) | 11,875,552 | 12,412,659 | Four transitions from period 1445 to 1449. The historical Geth route covers 347 transitions from period 1102. Five execution heights link to 12,382,889. |
| [15](reopened/fifteen/) | 11,875,648 | 12,412,752 | First paired state after the gap. [Restart output](reopened/restart.json) |
| [Short path](reopened/short/) | 11,875,744 | 12,412,842 | Collected first, 00:01:58 to 00:02:02. Bootstrap at 11,875,680. 464 participants at signature slot 11,875,809. |
| [16](reopened/sixteen/) | 11,875,744 | 12,412,842 | Later observation at 00:05:25, storage checked at 00:06:22. 481 participants at 11,875,810. |

Both paths reached the same finalized beacon root, execution height, hash and state root. They used two different updates to the same finalized block. They share a network and can share signers, infrastructure and upstream dependencies. Two updates do not represent two custodians.

* The shorter route uses the [execution policy](origins.json), [header source](header-source.json) and a signed light-client update. It checks the execution binding and that the selected starting header matches the one proved under the execution state. JavaScript and Geth recheck the selected committee and execution result.
* The replacement route checks the earlier archive, ordered committee transitions and a link back through execution history. Each new paired result verifies four proofs with three storage values per execution source. See [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) and [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935).
* Under the earlier rule, the [first local comparison](reopened/at-comparison.json) finished at 00:16:07 UTC, before the exclusive cutoff of 00:18:33 with 15 seconds of assumed clock uncertainty. After expiry the [offline result](reopened/historical.json) agrees on every field except scope. Reopening cannot reset the clock. Neither local clock nor past TLS sessions are independently attested.
* An attempt at slot 11,875,616 lacked the required adjacent parent. The two sources showed the parent at 11,875,614. This run was rejected. An earlier attempt at the final pair stopped on the time check. These failed runs are excluded. New inputs must pass without changing the bounds.

## Repeat the public control

Use Node 24, the locked local-console dependencies and the offline Go dependencies for the execution and consensus readers. Use a clean checkout. From the repository root, in a Linux environment supporting unprivileged network namespaces, run the following. The short path needs no period files. The long run needs the [existing period archive](../README.md) and can take several minutes. Provide an absolute path to the 35 files in `HISTORY`. Do not run any programs from an evidence archive.

```bash
set -euo pipefail
cd release/sepolia/replay/corroborate
unshare -rn node --test --test-concurrency=1 resume-gap.test.mjs origin/aligned.test.mjs
unshare -rn bash origin/reopened-example.sh uncertain
export HISTORY="${HISTORY:?directory of locked period files}"
unshare -rn bash origin/reopened-example.sh restart | cmp - origin/reopened/restart.json
unshare -rn bash origin/reopened-example.sh rotation | cmp - origin/rotation-five/long.json
```

The [script](reopened-example.sh) pins the exact public inputs for reproduction. The restart command reopens through step 15. The rotation command reopens all 18 steps. The uncertain command succeeds only when both readers have run and the original outside observation fails at the clock check. The former short and historical commands must now exit unsuccessfully. Their original responses are preserved at [8dbc05e2](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/8dbc05e2cdb8e40848a04704891637220e35c78a/release/sepolia/replay/corroborate/origin/reopened). The additional historical groups after period 1439 are capped at 20. This does not widen the four-transition limit on a gap or the one-transition limit on the short proof. A skipped required slot, incomplete group or broken link blocks acceptance.

## A new operator run

Use separately operated synchronized clients with known sources of initial trust. Record any shared upstream, sync dependency and time source. Complete [the local collection and reservation](ADVANCE.md) **before** requesting the separate execution proofs. Use the actual bound on clock error, between 1 and 60 seconds. Preserve the two original client files, reservation and all three fingerprints independently. The two-client path reopens them. A different slot, root, order, late reservation or partial input stops the comparison. There is no automatic fallback to the public control.

Use the same client variables as in ADVANCE. The following shows argument order from the `corroborate` directory. Here `gap` contains the new gap directory and its retained fingerprint. `pairs` contains one to four fresh directory, checkpoint fingerprint and storage fingerprint triples. `prefix` starts with `-- verify` and the retained count. See the script for a fully expanded example of those arrays. Use your own fingerprints and observations for the live comparison.

```bash
outside=("$A" "$PIN_A" "$B" "$PIN_B" "$HOLD" "$PIN_HOLD"
  "$POLICY" "$PIN_POLICY" "$HEADER_POLICY" "$PIN_HEADER_POLICY"
  "$ORIGIN" "$PIN_ORIGIN" "$HEADER" "$PIN_HEADER" "$SHORT" "$PIN_SHORT")
unshare -rn node origin/aligned.mjs current two-clients "$ERR" \
  "${outside[@]}" against "${gap[@]}" "${pairs[@]}" "${prefix[@]}"
```

The outside head must be selected before the last archive observation with disjoint uncertainty intervals. The two signature slots must be strictly ordered and at most 64 slots apart. One signed update copied twice is refused on this path. Both sides must bind exactly the same finalized target. The job must finish before the earlier of the one-hour outside and 30-minute finalized limits, less clock error. These are review constraints. They do not establish a network weak-subjectivity period. See [Ethereum's explanation of initial trust](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/).

The two-client test uses simulated client observations. A real separately operated run is still needed. Report platform, revision, old and new public heights, whether an outside reference already existed, shared dependencies, first mismatch and whether the replay finished before its limit. Keep local client information and private custody data off GitHub. No CAW account recovery, protocol contract, payment or authorization is inferred from these Sepolia controls.
