# What an earlier reader can rule out

[Verify a later state from the earlier holder root using three files](HOLDER.md). The short reader and full 13-checkpoint reader reached the same execution block. Both records are historical. Independent starting trust remains open.

On 21 December 2026 at 07:13:57 UTC the full read-only Sepolia replay reached execution block **12,381,371**. An independently reported starting root constrained the reader before it accepted that result. This run is evidence about one history. **It cannot authenticate an initial root for a new participant.** No CAW deployment, accounts, wallet, secrets or spending were involved.

A new [outside execution check](EXECUTION-FIRST.md) can pin an independently finalized execution hash before acquisition and compare the parent path with the storage proof. The historical results below do not have those separate inputs.

## The extra check

[WD-27 published four values](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) at 03:48:54 UTC. Keep [the exact public values](corroboration/other-holder.json) separately from the archive and compare the *complete* hashes directly with the original. The publication time and its relation to independently controlled equipment have to be checked by the holder. The command takes a caller-supplied time, not a trusted timestamp service.

- The earlier 88-link path includes WD-27's slot **11,840,320**. The reader reopens the light-client bootstrap at *that* root. Using its committee, it verifies the previous signed root at **11,840,384** and execution block **12,380,003**. Our eleventh local digest differs from the other reader's tenth. Neither digest can substitute for those roots.
- The reader checks the new signed head at **11,841,824** using the peer bootstrap, the older local bootstrap and the newer origin at **11,841,760**. It verifies the old signed root, execution block hash and the peer's starting root under the new execution state. For the peer root the reader derives the occupied successor **11,840,321** from the parent sequence and verifies both timestamp and value in [the beacon root contract](https://eips.ethereum.org/EIPS/eip-4788). This prevents a newer entry at the same ring index from counting. The old block hash uses [the execution history contract](https://eips.ethereum.org/EIPS/eip-2935).
- The extended path reaches **11,841,856**, signed at **11,841,921** with **485** participants. The full reader verifies all 12 checkpoints, including the preceding one, in one traversal of the common prefix. JavaScript and Geth check the long history. Geth reports 343 periods. This interval did not cross a committee boundary. Neither the saved receipt nor the example output replaces a replay.
- The one-hour local limit for the new origin ended at **07:32:00 UTC**. At completion the check had **1,068 seconds** remaining after a 15-second clock allowance. A [second full run](peer-cycle/second-check.json) from a fresh process at 07:21:39 UTC, after tightening observer retention, had **606 seconds** left under the same deadline. The old root is an ancestor only. A new user needs new information, even if every hash here still matches.

Shared suppliers remain possible. There were zero independently authenticated fresh node captures in this sample. A public comment and a retained bootstrap do not prove the other operator's files, account control, clock, node independence or starting trust. See [weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) and [the outside observer procedure](OBSERVERS.md).

## Try it with no network

Use Node 24 with the existing pinned dependencies. Set `HISTORY` to the absolute path of the 35 exact period files described in [the long replay](CORROBORATION.md). Preload the Go modules and local toolchain first. No period files are needed for the short check. Run on Linux from the repository root with a private temporary directory. If network isolation is unavailable, disconnect the test guest first.

~~~bash
set -eu
o=release/sepolia/replay/corroborate/origin
scratch=$(mktemp -d)
unshare -rn node "$o/peer-example.mjs" > "$scratch/short.json"
cmp "$scratch/short.json" "$o/peer-cycle/short-result.json"
unshare -rn node --test "$o/peer-start.test.mjs"
export HISTORY GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
unshare -rn bash "$o/replay-renewal.sh" peer-cycle > "$scratch/long.json"
cmp "$scratch/long.json" "$o/peer-cycle/historical.json"
node "$o/peer-compare.mjs" "$scratch/long.json"
~~~

The only comparison result is `HISTORICAL_ONLY`. The [time-of-review receipt](peer-cycle/current-at-review.json) is a record of an earlier check. The [replayed receipt](peer-cycle/historical.json) must match every non-time field and exclude current status. [Short inputs](peer-example.mjs) include the hash of the full eleventh receipt, `eleven-recent.json`. A shorter intermediate report in that directory has a different hash. The first attempt to reuse that intermediate and a different retained copy of period 1432 both failed. Keep mismatches for review, never replace a pin to get a pass.

## Using a fresh peer reference

1. Agree who holds the outside root, which fully synchronized nodes provide current measurements and how to confirm fingerprints over channels you already authenticate. Record every shared dependency and clock error. Keep the previous accepted receipt, the seven independent peer inputs and the previous policy outside the archive **before** opening new history. If those sources cannot be established independently, stop at a practice result.
2. The first five inputs are a bounded public-values JSON file, its SHA-256, the verified publication time in Unix seconds, the old parent path file and its SHA-256. The other two are SHA-256 digests of `outside.json` and `held-proof.json`. Obtain these observations with `collect` if needed and check them independently. Files use the same formats as [continuity](CORROBORATION.md). A later observer must agree with all previous requirements. A public-values anchor must lie strictly within the earlier parent path. The origin, peer bootstrap and earlier signature must share a period. A newer cycle can cross at most one period and must supply its exact transition and any required signed bridge. A gap beyond the ring or missing transition stops the run. Reestablish trust separately if you cannot prove continuity.
3. First obtain the new inputs, including `carry.json`, as in [the combined procedure](CORROBORATION.md). Then run the following from this directory. Variables refer to your files and independently recorded pins. Each of `LEFT` and `RIGHT` comes from a different node. A previous acceptance that required observers also requires their original pair and the related prior signatures and parents. Never use `sample` as a fallback.

~~~bash
sourceArgs=("$VALUE_FILE" "$VALUE_PIN" "$POSTED" "$OLD_PATH" "$OLD_PATH_PIN")
repeat=()
# Required only if the previous cycle also matched a supplied root:
# repeat=(renew-observers "$OLD_SHORT_PIN" "$OLD_PARENTS_PIN" "$OLD_LEFT" "$PIN1" "$OLD_RIGHT" "$PIN2")
observation=("${repeat[@]}" observers current "$CLOCK_ERROR" "$POLICY" "$P" "$DIRECT" "$D"
  "$OLD" "$PRIOR" "$NEXT" "$OBSERVATION" "$HEADER" "$SHORT" "$PARENTS" "$TRANSITION"
  "$CARRY" "$LEFT" "$A" "$RIGHT" "$B")
node peer-start.mjs collect "${sourceArgs[@]}" - - --current-inputs "${observation[@]}"
# Retain and check OUTSIDE and HELD independently. Disconnect, then replay.
node peer-start.mjs joined "${sourceArgs[@]}" "$OUTSIDE" "$HELD" --current-inputs \
  "${observation[@]}" -- "$EXTENDED" "$LATER" "${CHAIN[@]}"
~~~

The clock is rechecked after the entire replay. A nonzero exit, overlapping time intervals, parent conflict, missing observation or malformed proof means incomplete. Do not fall back to historical mode to obtain a current result. The output includes a separate accepted receipt for a subsequent cycle. When saving the nested `receipt` as the next `when-recent.json`, pin the exact serialized bytes of that individual object, not the enclosing pair. Retain that file and its pin in your own custody, plus the raw sources and observer policy. A later operator must still authenticate how that custody was established.
