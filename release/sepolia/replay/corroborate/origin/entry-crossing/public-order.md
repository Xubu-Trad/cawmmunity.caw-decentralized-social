# What someone can check about the order of these observations

**Historical comparison only.** A later reader can check which bytes appeared in the public record and the order reported by GitHub. One operator made both sets of observations. The operator used some of the same services again. No new operator has authenticated a fresh starting point through this comparison.

The [older report on #82](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) gives three public values to check against the two saved beacon headers and the execution block. At publication the two slots were already 7,494 and 6,726 seconds old. A different value is a reason to stop. Agreement cannot make an old observation recent.

Run these checks in this directory with Node 24 and the existing lockfile dependencies. The order check uses local files only. It never opens links. The joined history check also runs the consensus and execution comparisons described [in the main instructions](../ENTRY-CROSSING.md).

~~~sh
node --permission --allow-fs-read=../../../../../.. order.mjs
node --test --test-concurrency=1 publication.test.mjs
~~~

## Public record · 27 and 28 December 2026, UTC

| Report | Latest update | Files | After capture | Before change | Before expiry |
|---|---:|---:|---:|---:|---:|
| [Opening commitment on 27 Dec](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8119670816) | 11:53:45 | 1 | 25 s | 264 s | 912 s |
| [Return on 27 Dec](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8120070822) | 12:15:24 | 3 | 123 s | — | 765 s |
| [Later observation added by edit](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8125297536) | 16:44:42 | 2 | 18 s | — | 735 s |
| [Opening commitment on 28 Dec](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8154489853) | 15:04:06 | 1 | 49 s | 747 s | 627 s |
| [Return on 28 Dec](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8155391564) | 15:35:43 | 3 | 225 s | — | 650 s |

The table uses the latest update time. The original invitation existed before the added observation. Using its creation time would give a false result. The first margin subtracts 15 seconds on each side. The other two use the posted time plus 15 seconds against the slot time of the committee change or a 30-minute limit from the finalized slot. Equality fails. These are local comparison rules. The allowance is an assumption. A recorded publication time cannot prove the accuracy of any participant’s clock.

## Optional independent check of the public record

A copy of both the record and the files from one archive is insufficient. A reader who keeps a separately obtained public response can pipe those exact JSON bytes into the same checker. To request the public records from [GitHub’s issue comment API](https://docs.github.com/en/rest/issues/comments#get-an-issue-comment), use the following only with network access and only if that request is appropriate. It sends the public comment numbers to GitHub. It needs no login, wallet, username being recovered or private material.

~~~sh
set -eu
for id in 7900929267 8119670816 8120070822 8125297536 8154489853 8155391564
do
  curl -qfsS --max-time 15 --max-filesize 65536 \
    "https://api.github.com/repos/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/comments/$id" |
    node --permission --allow-fs-read=../../../../../.. publication.mjs "$id" compare
done
~~~

A missing, changed or inaccessible response leaves a gap. Keep the earlier response and report the discrepancy without disclosing private URLs or credentials. The saved records omit contributor names, comment bodies and account metadata. The parser checks the thread, number, dates, body digest and ordered file digests or roots. A changed description also needs review even if the numbers stay the same.

The comparison deliberately depends on GitHub only for this optional check of what GitHub reports. GitHub can edit, omit or misdate data. Treat that value as a comparison against a root you trust from an independently operated node. An independent observer still has to establish the origin, freshness, sync state and custody of the starting root and keep their own evidence before comparing. See [weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) and [light client sync](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/).

No change to the [funded recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). An external party has yet to demonstrate control of a complete pre-outage archive and recovery with the builder unavailable. No release decision follows from a match.
