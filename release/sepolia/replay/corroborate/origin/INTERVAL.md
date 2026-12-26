# Hold a root before asking the archive

A new reader still needs an [external trust basis](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). This check gives two separately held observations and an earlier receipt veto power over one continuation. A digest identifies bytes. Whoever supplies a file and its digest together can choose both. The claims of operator independence, physical custody, honest time and safe initialization are outside this code.

## Field procedure

1. Before acquisition, agree on two independently administered, synced Sepolia beacon clients and their initial trust records. Check client provenance, synchronization, finality, clock error and upstream overlap privately with each operator. Pin the exact policy bytes outside the response archive. The policy has exactly the following fields. Replace the two placeholders with distinct lowercase SHA-256 digests of the private records. Use a justifiable bound of 1 to 20 seconds. If no bound is credible, stop.

~~~json
{"schema":"caw/sepolia/observation-policy/1","network":11155111,"earlierCustody":"<earlier-note-pin>","laterCustody":"<later-note-pin>","uncertaintySeconds":5}
~~~

2. Start with a [previous retained receipt](CORROBORATION.md) and its independently saved pin. For the first use set PRIOR to that digest. For all later uses set PRIOR to the last decision pin from outside the archive. The operator must preserve that pointer against deletion and rollback. If it is lost, stop. Reinitialization needs a new trust decision.
3. In the origin folder, each observer uses [operator.mjs](OBSERVERS.md) with their own local beacon port and output file. A captures first. B captures when the finalized tip has advanced exactly 64 slots. A's tip must equal B's lookback, including the root. Exchange the raw reports privately and authenticate their digests independently. Reserve between more than twice the clock error and 90 seconds after B finishes. The collection must begin more than twice the error after reservation and within 120 seconds of B finishing. An epoch gap, clock overlap, missing header or a different root requires stopping.

~~~bash
# Each operator, on their own client
node operator.mjs --local-beacon "$PORT" "$REPORT"

# Verifier, in origin
pair=("$POLICY" "$POLICY_PIN" "$PRIOR" "$A" "$A_PIN" "$B" "$B_PIN")
node interval.mjs reserve "$HELD" "${pair[@]}"
# Commit the returned reservation pin (HELD_PIN) separately before collection.
pre=("$HELD" "$HELD_PIN" "${pair[@]}")
~~~

4. Immediately start the [origin collection](README.md) with the agreed execution policy. Keep the direct header source policy and its pin separate. Acquire the extra path in parallel. The earlier signature check uses a bootstrap at A's older header and the committee branch under its root. It recomputes every parent up to the shared header, checks the first signed head from both bootstraps, and checks B's exact later root on that path. Rechecking the same signature does not add votes. The additional interval admits zero or one committee crossing. For one, replace both dash arguments with a file containing the single-element ordered signed update array and its digest. A crossing must actually verify.

~~~bash
node interval.mjs --collect "$EARLIER" "$DIRECT" "$DIRECT_PIN" "${pre[@]}"
# Save OLD_PIN independently. Collect both signed heads, the carry and both
# parent paths as in CORROBORATION.md. Then disconnect.
outside=(current "${pre[@]}" "$EARLIER" "$OLD_PIN" - - "$EXEC_POLICY" "$EXEC_PIN"
  "$ORIGIN" "$OBS_PIN" "$DIRECT" "$DIRECT_PIN" "$HEADER" "$HEADER_PIN"
  "$SHORT" "$SHORT_PIN" "$PARENTS" "$PARENTS_PIN")
node interval.mjs "${outside[@]}"
# args and CHAIN are the receipt-to-receipt arguments from CORROBORATION.md.
# Use the same execution policy, direct source, observations and path pins.
node guarded.mjs - - "${outside[@]}" --history sample current "${args[@]}" "$CARRY" \
  -- "$EXTENDED" "$LATER" "${CHAIN[@]}"
~~~

5. Use the two leading dashes only on the initial handoff. Afterwards pass the previous decision file and its independently retained digest. The inner sample mode verifies the [joined history](joined.mjs) without requiring simultaneous observations. The outer [guard](guarded.mjs) requires the staggered observations, identical source pins, the prior accepted head, the same first signature and a live expiry check after the full replay. Each path can stop the run. Preserve both returned objects separately as UTF-8 JSON using JSON.stringify(value) followed by exactly one LF. Check decisionPin and decision.nextReceipt independently before advancing the saved pointer. Keep the raw evidence and previous pointer. Never advance after a refusal, clock issue, missing file or partial write.

## Historical control

The [earlier path](corroboration/earlier.json) starts at real Sepolia slot 11,840,224, crosses 58 parent links and meets the [retained path](CORROBORATION.md) at 11,840,288. The test [constructs two reports](interval-example.mjs) around those public headers. Neither came from a separately operated synced node. This is a **simulation**. It has no authority to refresh expired evidence, enroll operators or activate any public transaction.

Use the same dependencies and retained HISTORY as in [offline reproduction](README.md#offline-reproduction). From the repository root on a disconnected host run the following.

~~~bash
set -eu
o=release/sepolia/replay/corroborate/origin
node --test "$o/interval.test.mjs"
result=$(mktemp)
GOWORK=off GOPROXY=off GOTOOLCHAIN=local unshare -rn -- bash "$o/replay-renewal.sh" staggered-fixture > "$result"
cmp "$result" "$o/corroboration/guarded-history.json"
~~~

[The full historical output](corroboration/guarded-history.json) is pinned at SHA-256 `c992714152b2fa390370108615811038fcf9f4d37e980c62154024cfd1454347`. It checked 58 earlier and 88 later parent links across the two paths. The short interval stayed within the same committee period. The observers were generated for this test.

A different operator must retain the starting pins, perform the collection while current and publish a separately witnessed result before this can count as outside evidence.
