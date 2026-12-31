# Before reporting a checkpoint comparison

**From the root of a fresh checkout, run `(cd integration/local-console && npm ci --ignore-scripts --no-audit --no-fund)`.** The [finality reader](../../observer/finality.mjs) resolves `@noble/curves/bls12-381` relative to `integration/local-console/package.json`. The existing lock there supplies curves 1.2.0. Installing the package in this folder or globally can leave the reader unable to start.

Use a disposable checkout of a reviewed revision. Install trusted dependencies during preparation. If you already hold an audited npm cache, add `--offline` to npm ci. Do not install or run anything from an evidence directory. The Go paths use Linux, Go 1.27.5 and the two local modules under [geth](../geth/go.mod) and [onboard/chain](../onboard/chain/go.mod). Provision their pinned caches before isolation. Broader operator tasks have [additional prerequisites](../operator/README.md). No period archive is needed for the short example.

## What was counted

The unit is a registered Node test, including test cases that invoke Go. Use all three file patterns below for the 31 December revision. The older counts predate `origin/entry-crossing/*.test.mjs` or describe a named subset. Use loopback only for local fixtures. Counts include parameterized tests.

| Revision | Files | Tests | Evidence |
| --- | ---: | ---: | --- |
| [80beac64](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/80beac64b0fd826e19c35e1dbc726bb0ecb8087f) | 28 | 157 | Local full set at that revision. It included Go calls. |
| [84a35aaa](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/84a35aaacc7d0e50ff22c16487f0ca3360cff95f) | 29 | 162 | Added five peer continuity checks. All 28 earlier test files retained their Git blob IDs. |
| [ba3be7fc](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/ba3be7fc5b2403f93465eb03e6de57ed8fdefa4d) | 30 | 168 | Added five entry proof checks and one peer continuity check. [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8082650167) observed 157 pass, 11 fail, all 11 with missing Go. |
| [2a2b2f80](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/2a2b2f807d38b79a7808f68ec17c93c6f55ba119) | 31 | 170 expected | Two new prerequisite tests and stricter refusal checks. Full rerun pending. |
| [7a0fc4d5](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/7a0fc4d57d5e58cd276125ddd5ba9b0a53c2199e) | 32 | 175 expected | Five new [two-start checks](origin/SEPARATE.md). Count by change, full rerun unreported. |
| [aabaa71c](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/aabaa71cac155530bb890b423c44b07a2a1b7c63) | 32 | 178 | Three further [restart checks](origin/COLD-STARTS.md). [WD-27’s clean rerun](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8085042722) recorded **155 passed, 23 failed**. Each failure reported `spawnSync go ENOENT`. |
| [1dbb9e5b](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/1dbb9e5b840b83a375f35362655a9bafebfe7947) | 33 | 182 expected | Four new [beacon lineage groups](origin/PARENTS.md). |
| [1a1d1316](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/1a1d13169b31aa38618c522dbd788b58992de7b0) | 34 | 187 | [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8086128820) reported **164 passed, 23 failed** after installing the locked JavaScript dependencies. The same 23 Go launches failed with `spawnSync go ENOENT`. The four beacon and five execution groups passed. |
| [7d79c137](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/7d79c13754dd10a1a5fbe349d386d8843fa292f8) | 41 | 206 | [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8094480274) ran 182 passing and 24 failing without Go. The full isolated rerun here with Node 24.20.0 and Go 1.27.5 passed 206/206 including both readers. |
| [Retained checkpoint](origin/ROTATION-FIVE.md) | 44 | 214 | Eight additional tests check the inventory, the prior observation and the exact end of both retained paths. The [rotation example](origin/rotation-record.test.mjs) rejects an older 16-observation output. |
| [Clock bounds](origin/ROTATION-FIVE.md#when-can-an-observer-use-a-signed-update) | 44 | 220 | Six new tests cover the lower time bound, actual observation times and the earlier ambiguous record. The old positive fixture is retained as a refusal. |
| [fe6c8ac3b4](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/fe6c8ac3b41a1301f42bba41984459c4acf6f7fe) | 51 | 289 | Local full repeat on 29 December, with the three nested entry test files. |
| [90f0e279c8](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/90f0e279c8c32e2157e472f2591b968523661a38) | 53 | 315 | Local run on 31 December. Includes 18 [window checks](origin/common-window.test.mjs) and 8 [local source and file checks](origin/common-source.test.mjs). |
| [a8db36e6e8](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/a8db36e6e8bc4179c4a199eff026487099843cf5) | 53 | 328 | Complete local repeat before the direct comparison. |
| [37f2ec2b56](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/37f2ec2b568025833800725b5cd4e48ea8facf2d) | 57 | 348 | The additional 20 tests cover [direct finality](origin/direct-finality.test.mjs) (7), [storage and history](origin/direct-history.test.mjs) (5), [an absent bootstrap](origin/boundary-restore.test.mjs) (5) and [interrupted downloads](origin/public-pair.test.mjs) (3). |
| This checkout | 58 | 357 | [Nine additional checks](origin/arrival.test.mjs) cover refusal reasons, stopping before secondary requests, and the incomplete observation with a missing bootstrap. |

**31 December 2026 UTC · Latest software result.** 357 local tests passed, with no failures, cancellations, skips or pending tests. The [live return](origin/rejoin/README.md) stopped at the first timing check on the later response. It has no storage or custody result. A [separate historical check](origin/rejoin/README.md#what-the-later-signed-state-shows) verified that the selected slot was skipped. It cannot identify the failed input. The diagnostic, seven input and mode refusals and twelve Geth header controls are outside the total. Some tests pass precisely because the reader refuses to confirm an incomplete history. Use the full [offline command](#reproduce) or run only the nine additional tests with `node --test --test-concurrency=1 origin/arrival.test.mjs` after the same setup.

**Earlier at 37f2ec2b56.** 348 passed with no failures, cancellations, skips or pending tests. The [preselected comparison](origin/DIRECT.md) met its local time limit. The second storage reader and [lost bootstrap replay](origin/BOUNDARY-RESTORE.md) ran later. Historical output cannot be used as a current checkpoint. No external custody, witness or authority to release follows from the result.

After [preparation](#reproduce), these shorter commands from this directory show the saved results and run the 20 added cases. They use the same offline environment and Go caches as the complete suite. The example commands, prerequisite and separate clock check add zero tests. The [optional privacy check](origin/BOUNDARY-RESTORE.md#can-the-private-comparison-run-without-access-to-services) repeats two cases under a process filter and also adds zero to the count.

~~~bash
node origin/direct-follow.mjs historical
node origin/direct-headers.mjs
node origin/boundary-example.mjs
node --test --test-concurrency=1 origin/direct-finality.test.mjs origin/direct-history.test.mjs origin/boundary-restore.test.mjs origin/public-pair.test.mjs
~~~

**Earlier on 31 December at 90f0e279c8.** 315 passed, 0 failed, 0 cancelled, 0 skipped and 0 marked todo. Node 24.20.0 and Go 1.27.5 on Linux, offline with loopback only. All 1,054 tracked inputs in the staged test copy matched the GitHub tree at [90f0e279c8](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/90f0e279c8c32e2157e472f2591b968523661a38). The 18 pinned packages are separate. Fourteen test files are here, 36 are in `origin` and three in `origin/entry-crossing`. Omitting the last three leaves out 16 tests. The prerequisite check and the separate clock example contribute zero to the total. These checks use available public examples and simulated controls, with no independent period archive. [Four public comparisons and limitations](origin/COMMON-WINDOW.md) include refusals that passing tests must reproduce. At that revision the only complete nine-change example required a later historical supplement. Keep the [recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) in place. No participation or new setup requested.

### Which outcome should these four examples produce?

Use the [offline preparation](#reproduce) below. The inputs contain no participant data. From this directory, after all four deadlines, run the following in the same disconnected environment.

~~~bash
cd origin
node common-example.mjs historical parent
node --input-type=module <<'JS'
import {example,downloads,lateParents} from './common-example.mjs';
import {verifyReturn} from './common-reader.mjs';
import assert from 'node:assert/strict';
for(const key of [false,true,'fixed','linked']){
  await assert.rejects(verifyReturn({...example(key),...downloads(key),mode:'current'}),
    /expired before checking/);
}
await assert.rejects(verifyReturn({...example('fixed'),...downloads('fixed'),
  lateParents:lateParents(),mode:'current'}),/historical only/);
console.log('Four expired. Historical supplement refused for current use.');
JS
~~~

On 31 December at 04:04 UTC the reader rejected all four as expired with the actual clock. The last example also stopped for expiry through the complete `node common-example.mjs current linked` command. Its earlier current run stopped for a stale entry. With the later parent headers added only in historical mode, the third example reproduced the stored [nine-change result](origin/common-window/fixed/verification.json) exactly. These are separate reproductions and do not increase the test count.

**Correction, 26 December.** Thank you to WD-27 for catching the stale count. The previous last row carried 175 forward after three tests were added to an existing file. At `aabaa71c` WD-27 used a clean Git archive on Linux/WSL with Node 24.20.0, network isolation, loopback enabled and test concurrency one. The prerequisite check located the JS library and exited 2 because Go was absent. The filtered group below passed 8/8 and the separate policy file passed 8/8. Both groups are already part of the 178. The additional failures are consistent with the stricter unavailable-reader checks. There is no independent Go result here. Short example, actual restart, historical exercise and live two-client observation were unrun.

The table records fixed revisions. When reporting a later revision, include the exact commit and Node's final totals even if the number of files stays the same. Record pass, fail, cancelled, skipped and todo separately. Leave the first failure visible without any private paths.

WD-27 also reported 11/12 for the short test list and 8/11 for the new pair. The actual short command could not run. Restart, historical, live two-client and separately operated recovery remain outside that report. The two occurrences of **157** refer to different runs. Do not subtract missing-program failures to infer a complete JS-only suite.

Some prior negative tests accepted any thrown error when invoking a second reader. An absent executable could satisfy such an assertion without checking the supplied proof. The direct refusal controls for held windows, changed proofs and committee packets now require the expected program diagnostic, no output, no signal or spawn error and exit status 1. Build errors and missing tools remain failures. A program diagnostic still cannot tell which internal condition stopped that reader. Keep the valid-packet controls and the independent JavaScript checks.

The [two parent walks](origin/PARENTS.md) add one file with four registered tests after `aabaa71c`. The expected total for this addition alone is 182 across 33 files. The new CLI transport exercise is a separate command. The historical row counts that change alone. See the dated results above for later full runs.

### What a reviewer can check without Go

[WD-27's 26 December report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8086128820) used a clean archive and Node 24.20.0. Without the install above, 20 tests failed to locate the curves dependency. Count those as a separate setup attempt. The later 164 passes include the nine new groups. The additional assertions in the existing restart suite do not add new test cases. No independent full Go run, separately custodied origin or live rotation follows from this report.

These nine groups use only built-ins, the ordinary checked-in header code and test data. Run from this directory. The optional local HTTP controls have their own commands in [the execution walk](origin/PAYLOADS.md) and [beacon walk](origin/PARENTS.md).

~~~bash
unshare -rn node --test --test-concurrency=1 origin/parent-line.test.mjs origin/payload-line.test.mjs
~~~

## Reproduce

Start at the repository root after provisioning. The first command inside the namespace checks the installed module and builds both Go targets offline. It has no proof inputs. A successful prerequisite check has **zero tests run**. The suite must still run.

~~~bash
set -euo pipefail
cd release/sepolia/replay/corroborate
unshare -rn bash -ec '
  ip link set lo up
  export GOTOOLCHAIN=local GOWORK=off GOPROXY=off CGO_ENABLED=0 GOFLAGS=""
  node review-check.mjs
  node --test --test-concurrency=1 *.test.mjs origin/*.test.mjs origin/entry-crossing/*.test.mjs
  bash origin/reopened-example.sh uncertain
'
~~~

## Reproduce the clock boundary without Go

Reviewers can run the five timing checks below with the locked JavaScript dependencies and no Go executable. Three checks exercise the comparison paths. One checks the input rules and one reads unaltered public records. A passing subset establishes neither the second reader's result nor fresh custody.

~~~bash
unshare -rn node --test --test-concurrency=1 \
  --test-name-pattern='^(the earlier and later signature slots|apply the full clock margin|a receipt cannot predate|a retained signature needs|the unmodified public traces)' \
  origin/aligned.test.mjs origin/peer-continuity.test.mjs origin/prior-stop.test.mjs origin/rotation-record.test.mjs
~~~

With both readers installed, run `unshare -rn bash origin/rotation-example.sh repeat` as well. The two refusal examples require the exact clock error after both readers have checked the signed data. Missing Go, a damaged input or a failed reader makes the exercise incomplete. The 14-second and 5-second samples must fail at the 15-second margin. The [110-second sample](origin/ROTATION-FIVE.md#when-can-an-observer-use-a-signed-update) remains useful for historical comparison.

## Other partial checks

For a contributor without Go, this **partial** check names exactly eight tests from the earlier pair of files. It cannot confirm execution by both implementations. Report the eight names and any missing dependencies separately. Do not use a subset to waive a failure of the complete suite.

~~~bash
unshare -rn node --test --test-concurrency=1 \
  --test-name-pattern='^(two private station shapes |do not promote a repeated witness|a faulty station|a warm copy|predeclare the endpoint|check time bounds|fresh proof alone|two local client pairs)' \
  origin/entry-proof.test.mjs origin/peer-continuity.test.mjs
~~~

An additional eight [restart and continuity](origin/COLD-STARTS.md) policy tests can run offline without executing Go. These include real historical execution proofs with simulated client labels. They never approve the two-operator path. Run them separately to avoid mistaking a partial count for the full suite.

~~~bash
unshare -rn node --test origin/separate-policy.test.mjs
~~~

The original two helper tests ran in memory with stand-ins for process outcomes. The [December 26 exercise](origin/ROTATION-FIVE.md) separately ran the actual readers on Linux. Report the exact revision, runtime versions, commands, totals including failures and skips, the first failing stage and whether a period archive was available. Keep addresses, local paths, client identities, pins, raw responses and selected names private. Historical replay cannot make a checkpoint recent or establish who controlled its source.
