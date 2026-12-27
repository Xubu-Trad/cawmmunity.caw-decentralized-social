# What happens when two boards use the last space?

[WD-27's report in #114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114#issuecomment-8133373353) reproduced the nine Journal checks and seven additional cases three times locally. That report identifies an important limit. Two requests can run in one JavaScript process and still take turns on a single database connection.

## Repeat the test

Use a trusted checkout containing [journal-isolates.test.mjs](journal-isolates.test.mjs), Linux and Node 24.20.0. Follow the [offline build steps](README.md#reproduce) through `export CAW_TECH`. Keep the source revision for the generated application at `8504cbfca8695bc3a5b8391503c22c3917ed0129`. The test code comes from this checkout. Do not point the test at a website, account, database or untrusted server bundle.

~~~bash
umask 077
unshare -rn node --test --test-concurrency=1 "$f/journal.test.mjs" "$f/journal-isolates.test.mjs"
~~~

The test runner starts one test file at a time. **Within each race, two Node worker threads load the built Journal separately.** Each gets its own fabricated visitor context, JavaScript isolate and SQLite connection to a new file in the system temporary directory. No real sign-in or request goes over the network. The public database is never opened. The fixture uses the built schema and the same parameter binding as the original local example.

The fixture fills one profile to exactly one attachment below 16 MiB, including the encoded media and UTF-8 caption. A barrier immediately before the first database write holds each participant until the other arrives. An early return, timeout or a missing arrival fails the test. The SQL comes from the unchanged application. No test code wraps admission in an additional transaction or retries failed writes.

## Local result · 27 December 2026 UTC

The worker SHA-256 was `a9289f0bc8f96dc9dc68c1e0ba869d95410d9fd36b2ebb83b539f3a64f11a95b`. Eleven two-writer cases passed on three successive runs. Both callers reached the barrier in all 33 pairs. Measured intervals around the database calls overlapped in 29 pairs. The other four pairs ran in sequence after the barrier opened. These timings are diagnostic. SQLite decides the order of the writes.

| Case | Observed invariant |
| --- | --- |
| Last attachment across two boards, both write-ahead and rollback journals | One success and one 413. No losing row. Exactly 16 MiB used. Repeating either request leaves the total unchanged. Removing the winner lets the original losing request succeed. |
| Reply and post on another board | One image fits. The reply keeps its own parent on retry. |
| Same request twice | Two success responses, one stored post and one charge against storage. |
| Same ticket with different boards | One success, one conflict, one row on the winning board. |
| Small and oversized submissions | Only the smaller one fits. |
| Two different profiles | Both can use their respective last space. |
| Text alongside the final image | Both are stored. |
| Like or reCAW during removal | Whether the reaction lands first or is refused, no reaction survives removal. |
| Profile erasure during publication | Either the request finishes before erasure or it is refused. No live post or media remains for that profile. The other profile's records survive. |

Every case performs integrity and foreign-key checks on the disposable copy. The final combined run also passed the nine existing Journal cases and fourteen language and release-note checks. The [original single-connection checks](journal.test.mjs) share the same [invented visitor helpers](journal-lab.mjs) with the new suite.

This exercise covers local SQLite and the generated Journal handler. It cannot establish how hosted D1 schedules separate requests or how a provider handles replication or a service interruption. Keep hosted tests read-only. Please report the source revision, server digest, runtime, first failing case and status pair in [#114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114). Leave out all visitor data and private logs.
