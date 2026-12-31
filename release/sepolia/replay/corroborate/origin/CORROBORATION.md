# Give a retained checkpoint a veto

**A separately authenticated start is still open.** A holder who previously established a root can now require continuity with it before following another source. A new holder without that starting evidence must still obtain an [independent checkpoint](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). Two public RPC responses cannot confer that trust.

[Checkpoint 12](PEER.md) also reopens a publicly reported earlier root, checks it under a later execution state and follows the committee from that specific bootstrap. Initial trust and separate custody remain open.

## What changed

The [offline reader](joined.mjs) joins four checks. Each can stop the run.

1. Reopen a prior receipt pinned by the holder while it was recent. Verify the original execution proofs, beacon header and signed light client update under the same pinned source policies. Replaying a stale checkpoint makes it an ancestor only.
2. Reopen the newer evidence. Verify the **same** first signed head both from its own bootstrap and from the previous sync committee path. Require the precise execution state root, participation and monotone signatures, slots and heights. In observer mode, require two separately pinned synced-node measurements before the new origin collection. Allow for both sides of the clock error.
3. Under that first signed state, [check both ancestors](continuity.mjs) again. The [beacon ring](https://eips.ethereum.org/EIPS/eip-4788) must contain the old signed root and timestamp, and the [execution ring](https://eips.ethereum.org/EIPS/eip-2935) the old block hash. A missing slot immediately after the earlier head, a gap beyond either ring, an unknown code hash, wrong key, bad proof or omitted committee transition fails closed. This is a deliberately bounded interval. The short bridge supports zero or one rotation. Longer gaps require more independently retained steps.
4. Reopen every retained long-path input through [renewal](renew.mjs). Check the previous checkpoint and its immediate successor through the JS and Geth readers, the later signed head and every occupied beacon parent back through the first update. Current mode rechecks expiry after all this work. A different valid tip observed during collection cannot silently replace the required first head.

The [combined result](corroboration/joined.json) does **not** establish who ran a service, prove past possession or bind a real CAW deployment to Sepolia. The claims above depend on separately acquired, correct pins, locally verified dependencies and a trustworthy clock. The example pins and the example responses travel in this same repository.

## Public read on 21 December 2026 UTC

| Evidence | Result |
| --- | --- |
| Earlier signed checkpoint | Slot 11,839,712 at execution 12,379,371. The old freshness window had expired. |
| Starting root | Slot 11,840,288, `0xa1ccb8b99e73b26f7b5b7dfa69373cf65bc69a782dd76ced18a73d8239552754` |
| Origin | 02:03:20, dRPC and Thirdweb with a Thirdweb proof, direct header via PublicNode. The first follow attempt returned `behind selected execution root`. Retrying against the original observation succeeded. |
| [Short history](corroboration/when-recent.json) | 02:08:28, signed slot 11,840,352 at execution 12,379,974. Both previous anchors proved. 59 parent links and five unoccupied slots. |
| [Eleventh observation](corroboration/eleven-recent.json) | 02:22:18, disconnected renewal, 918 seconds remaining. Signed slot 11,840,384, signature slot 11,840,450, 485 of 512 participants, execution 12,380,003. |
| Committee | 343 retained period transitions in the long comparison from 35 locked files. This particular advance stayed within period 1445. No new rotation is claimed. See the [earlier period change](origin.test.mjs). |
| [Combined read](corroboration/observed-time.json) | 02:31:22, 88 parent links, eight unoccupied slots. 359 seconds left after a 15-second clock margin. The outside-observer list was **empty**. |
| Expiry | 02:37:36 UTC before the margin. One hour is a local rehearsal limit, not a consensus rule. [A disconnected current check](corroboration/expired.json) started seven seconds after expiry and refused the same capture with exit 2 and zero output bytes. Historical replay still matched. |

[WD-27's own-policy run](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7899462794) on `6dffe8b` reported start 11,840,320 and the same signed height and execution height on a **different tenth** continuation. He recorded three refusals before success, on differing signed histories, an old signed tip and a lagging proof. He learned pins from his own machine over the same network, used public services with overlapping operators, and did not supply a synced client root. This is useful third-party process evidence. It does not authenticate the initial root or recover a funded account. [WD-27 supplied the public values](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267). The [comparison](corroboration/other-result.json) matched his starting root on the retained path, signed root and execution block hash. His tenth file and this eleventh file have different digests. We did not replay his private files.

For two separately held observations at different times, see [the staggered handoff](INTERVAL.md). The included example uses simulated observers.

## Reproduce without a network

Before disconnecting, install the locked browser dependencies from the repository root with `npm ci --ignore-scripts --prefix integration/local-console`. Use a trusted package cache or fetch the locked packages in a preparation environment. The beacon reader imports `@noble/curves/bls12-381` from this installation. An import failure means **not run**. This step does not install Go or supply the history.

Use the [locked dependencies and 35 period files](README.md#offline-reproduction) before disconnecting. From the repository root, with `HISTORY` exported as an absolute path, use Linux, Bash, Node 24.20.0, Python 3.10+ and Go 1.27.5.

~~~bash
set -eu
o=release/sepolia/replay/corroborate/origin
python3 "$o/verify-corroboration.py"
node --test "$o/continuity.test.mjs" "$o/joined.test.mjs"
result=$(mktemp)
GOWORK=off GOPROXY=off GOTOOLCHAIN=local unshare -rn -- bash "$o/replay-renewal.sh" corroboration > "$result"
cmp "$result" "$o/corroboration/joined.json"
~~~

The independent Python calculation covers SSZ roots and parent continuity only. It checked all 89 headers, matched the original 60 exactly and refused all 89 single-header omissions. Its expected roots are fixed test values. The [JS tests](joined.test.mjs) exercise the time boundary using saved clock values. No test advances a live clock or creates a new external witness. If user namespaces are unavailable, use an actually disconnected host and record the isolation used.

## For a holder with fresh inputs

Use [two synced nodes](OBSERVERS.md) and a pinned prior receipt stored **before** acquiring the new origin. Obtain pins through separately authenticated channels. Do not set both pins from a download that includes the evidence. Keep all local files private. Sample the nodes close in time and before the new collection, within 120 seconds, and leave more than twice your declared clock uncertainty before collecting the new origin. The observer's client must have been synced from a source the holder can defend. Public endpoint selection alone is insufficient.

Use [the collection procedure](README.md) for `origin.json`, `header.json`, `short.json` (first signed update) and `later.json` (second). Acquire [two parent paths](LINEAGE.md) ending at the first and second heads as `parents.json` and `extended.json`. `OLD` must contain `when-recent.json` from a previous current **bind** or the previous renewal's `accepted` object, plus that step's `origin.json`, `header.json` and `later.json`. Use the exact pinned bytes. `TRANSITION` is a SHA-256 of `transition.json` containing the ordered signed update array for a committee crossing, or `-` only for zero crossings. Supply every digest independently.

~~~bash
# Run from the origin directory. Shell variables below name your files and pins.
args=(15 "$POLICY" "$P" "$DIRECT" "$D" "$OLD" "$PRIOR" "$NEXT"
      "$OBSERVATION" "$HEADER" "$SHORT" "$PARENTS" "$TRANSITION")
node continuity.mjs --collect current "${args[@]}" -
# After collecting carry.json, pin CARRY on a separate channel.
# Disconnect. CHAIN starts with the new count and source choice followed
# by every retained input in the order in replay-renewal.sh.
node joined.mjs observers current "${args[@]}" "$CARRY" \
  "$LEFT" "$A" "$RIGHT" "$B" -- "$EXTENDED" "$LATER" "${CHAIN[@]}"
~~~

If the prior step also required an observer root, prefix the `observers` argument with `renew-observers OLD_SHORT_PIN OLD_PARENTS_PIN OLD_LEFT PIN_1 OLD_RIGHT PIN_2`. Both previous files and the two new observations must then verify. The reader refuses to drop a required earlier root. The holder must also keep the matching earlier observer commitments outside the archive. Replacing an earlier human witness is a review decision, never an automatic trust update. Starting without the previous authenticated chain requires a separate fresh bootstrap.

[public-values.mjs](public-values.mjs) can compare another reader's voluntarily shared public chain identifiers against one retained head. Pass the local receipt, its pin, the longer parent file, its pin, the other reader's JSON and the independently checked SHA-256 of that JSON. Use exactly `network, slot, root, finalized, signedRoot, height, hash, checkpoint`. Heights and slots are integers, roots and block hash are 0x-prefixed full hashes, and the checkpoint file digest is lowercase unprefixed hex. The other reader must have started inside the verified path. Checkpoint file digests may differ. This utility does not re-execute their files, prove their identity or authenticate the supplied head. Reproduce the complete local proof first.
