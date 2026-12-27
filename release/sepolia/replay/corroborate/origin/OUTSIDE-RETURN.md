# How far can a checkpoint published before a second observation take us?

**27 December 2026 UTC · read-only Sepolia · expired.** A second signed checkpoint preserved the earlier beacon root and execution hash. The same files passed the live age check at 05:31:51 and failed it at 05:38:34, one second past the exclusive limit. An offline reader can still reproduce the historical comparison.

**One observer. Zero new independent confirmations.** A new operator must establish a recent starting root separately. Copying our root, our time or our files cannot do that. The [funded recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) has its own source and witnesses. This test used public Ethereum history only.

## What happened

The previous [18th checkpoint](rotation-five/eighteen/checkpoint/pki/link.json) fixed slot 11880544 and block 12417332. The [older trace](ROTATION-FIVE.md) has a prior [outside reference](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267). Its use window had already closed. Here it is a constraint on history. It cannot authorize a fresh start.

| Record | Observation ended | Finalized slot | Execution block | Age at end | Signing slot | Participants |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [First](outside-return/first.json) | 05:18:48 | 11884512 | 12421086 | 984 s | 11884577 | 487 |
| [Return](outside-return/second.json) | 05:22:25 | 11884544 | 12421117 | 817 s | 11884609 | 487 |

At 05:19:38 the [public record](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8112717158) committed to SHA-256 of the first file, including its last newline. The return signature slot began at 05:21:48. Allowing the declared 15 seconds of clock error left 115 seconds between the latest plausible announcement and that signing slot. The committee signed the attested header at slot 11884608, whose slot time was 05:21:36. The stricter comparison with this signed field leaves **103 seconds**. The reader now requires the announcement to precede both slot times. Neither timestamp proves the wall time when a participant signed. Check the original comment and edit history separately. The program accepts the fingerprint and publication time from its caller. It cannot establish who saw those bytes or when they did.

Each visit checked the finalized epoch and root at the head state on ethPandaOps, ChainSafe Beaconstate and PublicNode, with the expected HTTPS public keys. A head can itself be unfinalized. The comparison uses its finalized checkpoint and rejects an optimistic response. Two origins omit the optimism flag. The reader also requires a matching signed light-client update via ChainSafe Lodestar and verifies its committee, finalized branch, execution header and storage proofs. The execution data came from Tenderly. Common infrastructure or operators remain possible. Saved JSON does not preserve independently verifiable TLS sessions.

At each stop the reader verifies the predecessor in **both** beacon root history and execution block history under the signed state. It checks the beacon timestamp, both ring positions and the previous execution hash. Both the earlier bootstrap and the [reopened bootstrap](outside-return/first-start.json) led to the identical second state. The [timed result](outside-return/when-checked.json) contains the exact roots, heights and hashes.

## Reproduce without network access

Use the [pinned review setup](../REVIEW.md) from the repository root. This additional run used Node 24.22.3 on Windows with the locked @noble/curves 1.2.0 and @noble/hashes 1.3.2. Keep LF bytes. No wallet, key, RPC or current checkpoint is needed for these commands.

```sh
node --permission --allow-fs-read=. --no-warnings --test --test-isolation=none --test-reporter=spec release/sepolia/replay/corroborate/origin/outside-return.test.mjs
node --no-warnings --permission --allow-fs-read=. release/sepolia/replay/corroborate/origin/outside-return.mjs historical 15 0xfe42cd84e74b49c4b98b94f3177506cf3b2dbd075c67aa2d264125ed778b1317 12417332 release/sepolia/replay/corroborate/origin/rotation-five/eighteen/checkpoint/pki/link.json 8d9733048c3248431e7340d0b7ba0288f3053c85c3397e6e06640737638ada90 1798348778 release/sepolia/replay/corroborate/origin/outside-return/first.json release/sepolia/replay/corroborate/origin/outside-return/first-start.json release/sepolia/replay/corroborate/origin/outside-return/second.json 0x684809ea414c5c50f04693b4fa24e8e4b32838a7e5f63bf3a7bc855f7aef3b0f
```

Expect 14 tests passing, then `HISTORICAL_ONLY`, a null check time, a 115 second lead, and `latestUseExclusive` equal to 1798349913. Replace `historical` with `current` on those same files to check rejection with exit 2 after 05:38:33 UTC. Never adjust the local clock to make a stale result pass.

Tests include one origin dissenting, a missing response, a swapped earlier fingerprint, late publication, replay, missing history, wrong execution header or committee, and a transition that precedes the supplied bootstrap. The age policy is local to this experiment. It requires a 1–120 second error allowance chosen before reading, separate non-overlapping observation and announcement intervals, an already-started signing slot even on a slow clock, and strict use before the earlier of one hour after the first slot or 30 minutes after the later slot, less the error allowance. It gives no permission to trade or deploy.

## A real obstacle at a committee boundary

The full update returned for period 1450 finalized slot 11878400, **earlier** than both inputs. Direct verification refused it from either later bootstrap. Rather than move either input backwards, [the staged check](outside-return/pre-rotation.json) proved that occupied boundary and block 12415308 against the signed first state. It matched all 512 keys and the aggregate across the three bootstraps and verified the transition from the proven boundary. At 05:26:18–05:26:50 this was collected **after** the return above. It cannot establish a live rollover. The observed pair stayed in period 1450. One later attempt to fetch another proof was incomplete. No weaker fallback was used.

For an actual crossing the period proof must finish before the next visit, with disjoint clock intervals. The successor must sign the later state and that state must still prove both earlier histories. A missed boundary, overwritten ring, missing proof, uncertain time, or incompatible update stops the exercise. The 13 checks cover the staging path and its rejection cases. A later signed observation in the successor period is a separate requirement.

## A separate operator's fresh check

1. Establish the prior beacon root, height and bootstrap **outside the archive under test**. Hold the full observation locally and record origin, UTC, clock uncertainty, who operates it and any common providers. If initial trust is unclear, report that explicitly. See [Ethereum weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) and the [light-client sync protocol](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/).
2. From an empty working directory for output, run the [collector](observe-head.mjs) with the arguments below. It reads public Sepolia endpoints and writes new files only. Network operators see your IP, timing, slots and heights. Do not send usernames, credentials or archive paths. If an origin key changes, stop for review. The first point must be in the earlier bootstrap's period and both history entries must still exist.
3. Confirm the first digest independently and commit it with the declared clock error and an observable time **before** the next attested slot and signing slot. Keep a separate copy outside the service. Collect the first bootstrap while fresh. Use the optional period file only when staging a crossing. If the full transition is already usable from both bootstraps, a one-element array of the full update is also accepted.
4. On return, collect against the first finalized slot and height. Obtain the expected later root from a separately held observation. Use independent values for all uppercase arguments. Run the offline reader with network access disabled. Report every refusal, dissent and missing record. A successful `TIMELY_RELATIVE_CHECK_ONLY` still leaves starting trust and custody open.

```text
node PATH/observe-head.mjs --public-read-only ERROR PRIOR_SLOT PRIOR_HEIGHT FIRST
node PATH/observe-head.mjs --public-start ERROR PRIOR_ROOT PRIOR_HEIGHT PRIOR_BOOTSTRAP FIRST_DIGEST FIRST FIRST_BOOTSTRAP [PERIOD_FILE]
node PATH/observe-head.mjs --public-read-only ERROR FIRST_SLOT FIRST_HEIGHT LATER
node PATH/outside-return.mjs current ERROR PRIOR_ROOT PRIOR_HEIGHT PRIOR_BOOTSTRAP FIRST_DIGEST PUBLICATION_UNIX_SECONDS FIRST FIRST_BOOTSTRAP LATER EXPECTED_ROOT [PERIOD_FILE]
```

PATH is the directory containing this document. Use decimal seconds and heights, 0x-prefixed roots, and lower-case SHA-256 hex without a prefix. Omit brackets and optional files for a same-period check. The collector never posts the fingerprint for you. Do not use these examples to establish a new trust anchor on someone else's behalf.
