# When several boards share the last image slot

[WD-27’s seven cases in #114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114#issuecomment-8133373353) highlighted a problem with the first test. Sending four images and a text post together can still let one synchronous SQLite connection take the requests in order. The [new test](journal-isolates.test.mjs) independently implements those cases from the report. It gives each request a separate JavaScript worker and SQLite connection. The test uses invented visitors, a fresh local database and the built Journal handler.

## Results on the Reading 17.4.3 worker · 28 December 2026 UTC

**One image fit. The other three left no rows.** This held on all three runs in both SQLite journal modes. A text post succeeded even at the limit, and the winning image kept its author and board. The winner changed between runs.

| When the requests reach the first write | What the test checks |
| --- | --- |
| Four images on three boards, plus one text post | One image returns 200, three return 413 and the text returns 200. The profile uses exactly 16 MiB. |
| The same five tickets plus another person’s image | Identical outcomes for the five retries, no duplicate posts, one new image charged only to the second profile. |
| Delete the winner, then retry all three losing tickets | Only one image takes the released space. Its author and destination are correct. The second profile keeps its original charge. |
| One image and two images in opposite submission orders | Only the single image fits, whichever request was listed first. |

The [recorded responses](results/writer-groups.json) list the status codes in request order. **14 of 14** cases passed on each run. The middle run included the other nine Journal checks and twenty language and release checks, **43 of 43** in total. Across three runs, the measured database call intervals overlapped in 32 of 36 two-request races and in 168 of 168 pairs within 18 larger races. Intervals include waiting for SQLite locks. They cannot show simultaneous commits or how hosted D1 schedules writes.

The fixture starts one image below the 16 MiB limit, counting the encoded media and UTF-8 caption. It waits for every competing writer at its first write. A missing writer or a timeout fails the test. It does not add transactions or automatically retry writes. The larger groups use both write-ahead logging and rollback journals. Each case checks database integrity and foreign keys.

## Repeat offline

Use two reviewed LF checkouts. First build [the published application](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/12d3c84c7956496b0806fa1eec9916318c928200/sites/common-room/first-light) on Linux with Node 24.20.0. Follow [the build steps](PLACE-TEST.md#repeat-offline) through the exports of `CAW_BEFORE` and `CAW_TECH`. Leave both values as **absolute local paths**. In the same shell change to the root of the second checkout, the one containing this test and report. These are local test copies only. Do not use a production database, remote URL, real account or untrusted server bundle.

~~~bash
set -eu
umask 077
f=sites/common-room/first-light
printf '%s  %s\n' '168c7cb818497546d3ac678490c222653e764cb77d8b56b1a849fe0031b0f732' "$CAW_TECH/dist/server/index.js" | sha256sum -c -
unshare -rn node --test --test-concurrency=1 "$f/journal-isolates.test.mjs"
unshare -rn node --test --test-concurrency=1 "$f/journal.test.mjs" "$f/journal-isolates.test.mjs" \
  "$f/languages.test.mjs" "$f/notice.test.mjs"
unshare -rn node --test --test-concurrency=1 "$f/journal-isolates.test.mjs"
~~~

The worker digest must match before testing. Timing and which ticket wins can vary. Please report the first disagreement and status codes in [#114](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/114). Keep private logs, data and account information out of the issue.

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

[Original two-writer instructions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/91103461fce3455d3038dafd65585c01bfebfb3c/sites/common-room/first-light/JOURNAL-WRITERS.md) for the earlier worker. Neither run exercised hosted replication, outages or multiple real accounts.
