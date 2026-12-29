# Was the same source present before the cutoff?

A connection failure in a new empty network would tell us almost nothing. This optional [witness command](range-window.mjs) stays beside **one or two agreed local practice listeners** through a [two-holder recovery](range-pair.md). It first checks an independently retained [observation](WATCH.md). It then requires the right service before either arrival, and again after both holders have reopened their copies. It checks for refusal at three specific times. It never contacts a holder or asks a source for a name.

This adds a private timing record for flexible ranges. It does not replace the [six-file procedure](custody-witness.md), authorize an outage or establish independence. Both earlier public 12-block readiness reports stay practice only.

## Who has to see what

* The source must be a disposable local trial agreed by the participants. The builder cannot supply everyone's only source or choose the trusted reference. **Do not stop a public service.** Only the designated test operator may stop the trial.
* Each holder gets the agreed inputs independently, keeps their own ordinary responses and backup digest before the cutoff, and reopens them after restarting separately. Use the real reboot mode for any reboot claim. They must keep the comparison private and be able to reconstruct the whole book without access to the builder.
* The witness needs a route to the origin and tip outside those archives. Save headers and four program proofs and compare with a separate Geth reference **before** the window. Retain any prior point too. If prior evidence exists, include it at every step. A new round cannot overrule an older conflicting point.
* The witness needs direct visibility of the disposable listeners in one isolated Linux workspace. If all they see is a local forwarding process, a refusal says something about that process alone. If this topology is unavailable, record this check as **NOT RUN**. Separately establish which machines were disconnected, who controls them and whether mirrors or fallback routes remained available. Do not expose a port, turn off an unrelated service or change the hosts' networking for this check.

## Private inputs

Use Node 24 in this directory. Use canonical absolute paths, private 0700 directories and 0600 files. Keep a separate copy of each digest away from the work area as soon as it is produced. **PINS** is the witness's private mount or staging area for those independently retained copies, not a second filename in the source directory. Keep it separate from the ordinary witness directory **W**, the new empty **ROOM**, and the observation folders. A measurement can read an already retained digest. It cannot fetch or authenticate one.

1. Use [the observer steps](WATCH.md) including the separate Geth comparison. Set `point` to the six current observation arguments below. If extending an earlier observation, set `old` to the same six arguments for that point. Keep prior and current tips, reference files and externally retained seals outside either observation directory.
2. Follow [the paired instructions](range-pair.md#private-procedure-for-a-separate-source) for **MODE**, **REV**, **W**, the two holders and the witness function. Keep a separate private note of participants, their custody and source dependencies, which inputs each recognized independently, the exact agreed local ports and the measured uncertainty. Save its SHA-256 as 64 lowercase hex digits in `PINS/roster.pin`. The command binds that value without inspecting personal details.
3. **PORTS** is exactly the agreed decimal loopback test port or two ports separated by a comma, in the same order throughout. **MS** is a conservative clock uncertainty in milliseconds, 1–60,000. Allow more than the sum of both uncertainties between every adjacent event. If you cannot justify the clock, stop. The whole round must fit within 24 hours. The stop must finish within 15 minutes of the second service check including uncertainty. These are trial bounds only.
4. Use a **single** private Linux network namespace with loopback only for the witness measurements and trial listeners. The command checks the boot and network namespace. Do not run each measurement under a fresh `unshare`. The original holder isolation and witness record commands remain separate.

~~~bash
set -euo pipefail
umask 077
point=("$N" "$TIP" "$ROUND" "$OBS" "$REF" "$SEAL")
old=()
# If applicable, set old=("$N0" "$TIP0" "$ROUND0" "$OBS0" "$REF0" "$SEAL0")
window() {
  node range-window.mjs "$1" "$MODE" "$REV" "$MS" "$PORTS" \
    "$ROOM" "$W" "$PINS" "$PARENT" "$ROLES" "${point[@]}" "${old[@]}"
}
~~~

## Order matters

After **every** window row retain `ROOM/<step>.pin` separately as `PINS/<step>.pin`. After each ordinary witness row independently retain `W/<stage>.pin` the same way. The verifier rechecks each of those pins against the retained records. Do not post them.

| Order | Witness action | Required observation |
| --- | --- | --- |
| 1 | `window start` | All listed listeners return the agreed local chain number and the complete hash-only header at the pinned height. The reader recomputes the header hash. |
| 2 | Record `arrive`, then `ready` with the ordinary witness function. | Both arrivals precede both restart reports. Wait between records. |
| 3 | `window online` | Both reports are in. The same route list and independently observed tip still match. |
| 4 | Observe the agreed cutoff. Save the SHA-256 of a fresh private observation note in `PINS/cutoff.pin`. Run `window closed`. | Every agreed local listener must actively refuse the TCP connection. A timeout, network reset or arbitrary listener is inconclusive. No application data is sent. |
| 5 | Set `STOP_DIGEST="$PINS/closed.pin"` for `witness outage`. Record `challenge` after the margin. | The exact closed reading, including the note digest, precedes the challenge. Select the test name only now, privately. |
| 6 | Each holder runs `hold` alone. Witness both sealed commitments with `freeze`. Run `window held` before releasing the freeze record. | Same listeners still refuse connections. Do not open either result yet. |
| 7 | Have both holders independently open their frozen answers. Record `compare`. Run `window end`. | The full book, selected account and activity agree under the challenge. Listeners refuse again. |
| 8 | `window verify` | Reopen the observation, witness chain and retained window records offline. This final command makes no connection and permits a separate isolated reviewer. |

An attempt marker is created before the first connection of each step. If interrupted or refused by the checker, retain the entire incomplete record. Never remove a marker to retry. Record the earliest failure, start a fresh round and keep the disagreement alongside any later result. If a second holder never opens, the window stays incomplete. An endpoint that disappears and returns **between** samples could go undetected. A malicious custodian can rewrite their own files. A process clock, namespace or digest cannot identify a person, prove physical separation, authenticate a public chain or prove continuous downtime.

## Reproduction and limits

~~~bash
unshare -rn bash -ec 'ip link set lo up
  node --test --test-concurrency=1 range-window-core.test.mjs range-window.test.mjs range-pair.test.mjs watch-core.test.mjs'
~~~

On 26 December the [four logic groups](range-window-core.test.mjs) ran in a JavaScript isolate with byte, hashing and test adapters. The invented 11→12 example rechecked prior continuity, two planned routes and both recovered books, including a fresh offline selection. There were 34 synchronous and 20 asynchronous refusals. The [command exercise](range-window.test.mjs) ran with simulated files, listener and clock adapters. It used 18 initial and 8 extension reads plus four pre-stop requests. An early stop on a live listener failed. Its marker prevented an in-place retry. Three subsequent refusal rounds on the positive path and offline verification agreed. Fourteen damaged inputs were rejected.

The literal Node commands, kernel checks, separate machines and a witnessed recovery against an independently acquired source still need reproduction. Publish only the revision, method, role, shared dependencies, relative times and uncertainties, sample counts, aggregate comparisons, earliest failure or dissent and any checks not run. Never include a name, endpoint, pin, raw packet, private path or access material. This test cannot turn on signing, approve a candidate or close a release gate.

## First outside rerun and one intermittent failure

[WD-27 reported on 26 December](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8085423013) from a clean archive of `e9e542e1`, Node 24.20.0 on Linux/WSL with loopback enabled inside the namespace. The first full run had **one failure** in the listener test. The individual test passed twice, then two whole runs passed **206/206**. The report does not include the first failing stage or assertion. Keep the failure open. Timing is one possibility. It has not been established as the cause.

The normal-network refusal in the same report is expected. The test requires a separate network workspace with only loopback and rejects other interfaces before it starts the listener. An empty namespace created only for the refusal check would produce an invalid observation.

The synthetic test now reports the first incomplete stage, its elapsed milliseconds and the wall clock difference from monotonic elapsed time for that stage. This is a diagnostic hint, separate from the clock samples checked by the witness. Keep the first failure even when later attempts pass. Run the tests from a fresh directory inside an isolated guest. Share only the revision, test name, stage, relative timings, whether isolation and loopback were ready and the fixed assertion label. Do not post a raw log.

A separate controlled test checks touching uncertainty intervals, a 1 ms gap and both directions of clock drift at and 1 ms beyond the allowed difference. All five logic groups passed in the JavaScript adapter including 34 synchronous and 25 asynchronous refusals. The revised Linux listener command remains unrun here. No listener is retried. These tests retain the original time, isolation and refusal rules. WD-27 reported no Go, browser, private inputs or independently sourced funded archive in this run.
