# Recheck the preparation build against recovered receipts

A reviewer can rebuild the four proposed contracts and browser reader, reopen the seven observations, and feed the same block into a browser **with no builder running**. No credentials, transaction submission, grant, wallet or deployment are part of this procedure. All amounts, receipt outcomes and block times belong to historical Sepolia. The recovered accounts on that network were a public test address and three absent contracts. [Funded names](../block-range/logbook/GATHER.md) are a separate local experiment.

## Results on 20 December 2026

| Question | Observation |
| --- | --- |
| Did the candidate change? | The preparation record still requires the same seven review items. The source inventory covers 133 files. The candidate checks 148 inputs, of which 121 are funded inputs. Those sets overlap. |
| Do the recorded builds repeat? | Node 24.20.0 and 24.13.0 reproduced the same four contract records, historical 151-file site build and seven reviewed browser outputs. The historical site build is only for the candidate. It does not publish or replace Reading 16.3. |
| What reached the browsers? | The unchanged public transaction module checked block 12,373,674 and its parent. The archive contained 152 transactions and receipts. A selection reads the entire block. The test compared transactions at positions 0, 6, 38 and 55 covering types 2, 0, 3 and 1. Each selected receipt had the expected status and log count. |
| When did the historical sample expire? | At second 1,797,740,399 the browser still accepted the type 1 selection under the historical clock. It refused it at 1,797,740,400, one second later and on the real check date. |
| What else failed safely? | Every run rejected the actual revert at position 26, another root, another block, an absent transaction, a changed log in a different receipt, a missing receipt, replaced transaction bytes, a misplaced receipt and the wrong parent state. |

[Receiver result](reference-pilot/receiver.json) · [Browser matrix](reference-pilot/browser-checks.json) · [Build checks and failed attempts](reference-pilot/build-checks.json)

## Run it

Use a trusted Linux checkout at the revision under review. Do not run code from an archive. Use the three locked installs and the pinned external verifier source specified in [build prerequisites](../../README.md#reproduce-the-funded-candidate). Only the installs and source checkout are needed from that section. Omit the funded rehearsal. Prepare Go and the local reader as in [the operator guide](../operator/README.md). Install Python Playwright with Chromium, Firefox and WebKit. Record any browser binary override and its provenance.

Follow [the offline receiver](HANDOVER.md#receiver) through the first `--rebuild` process. Keep its input directory and restored work directory. The 89 JSON inputs travel separately from this repository. Independently obtain the expected media digest, historical root and local Go verifier digest. Repeating the posted values checks reproducibility. It cannot authenticate their origin.

In a second process, set `out` to the same absolute parent directory, `verifier_dir` to the absolute pinned external source directory, `root` and `digest` as above. Check the manifest fingerprint independently before supplying it. The following commands start in the repository root.

```bash
set -euo pipefail
umask 077
export GOPROXY=off GOSUMDB=off GOWORK=off GOTOOLCHAIN=local CGO_ENABLED=0 GOFLAGS=''
manifest=f2008f3e44751403811910d3fd36261bcb1462c26bbc891bd52812476be2c1cc
node sites/build.mjs
cd release/sepolia/replay/corroborate
node receiver-controls.mjs "$out/in"
node receiver.mjs "$manifest" "$verifier_dir" "$out/in" "$out/work" "$root" "$digest" "$out/kit"
python3 -B test-offline-receipt.py "$out/kit"
```

Use a new kit directory on each run. After an interruption retain failures and restart with the same restored records and another output path. Check the exit codes of both commands. A generated kit still requires the browser checks. Pass individual engine labels to the Python runner to isolate a failure, for example `desktop phone`, `webkit tablet` or `firefox`. Report missing engines. No HTTP server or running node is needed.

## How the checks connect

1. [The receiver](receiver.mjs) checks the separate package digest, compiles the reviewed contract inputs and compares every contract record. It checks the browser inventory and rebuilds the sites in memory against the prepared outputs. It repeats the package check before writing the kit.
2. The same process reopens the seven historical observations from slot 11,800,064, verifies the repaired link and verifies the two account snapshots and receipts again. It compares the block, state and receipt roots with the browser inputs. Saved success reports are not accepted as evidence. Only [the separate negative controls](receiver-controls.mjs) use a stored result as a test fixture.
3. [The converter](browser-kit.mjs) reconstructs the 152 transaction envelopes from the supplied public block, validates their hashes and checks receipt positions. It accepts only the four formats present in this sample. PublicNode and Tenderly each returned header 12,373,673. Each header was checked against the parent hash and the compared fields were identical after sorting. The [retained parent](reference-pilot/parent.json) contains no transaction list. Its bytes and the three original records are pinned separately.
4. [The browser adapter](offline-receipt.mjs) answers five read methods entirely from memory. It uses the exact public verifier. That verifier starts from the later root at slot 11,833,568, supplied outside the archive. It checks the finalized execution hash, parent header and transaction and receipt commitments before reporting a selection. A stored number lookup cannot establish the live canonical head.
5. [The browser test](test-offline-receipt.py) checks the real clock first, then sets a historical UTC time in a fresh offline test context only. The verifier has no clock override. File digests are checked before import and unexpected browser requests fail the run. The phone and tablet runs use emulated viewports. WebKit on Linux does not certify physical Safari.

## Release boundary

The two readers agreed on these inputs under the same operator. No current starting point, independently retained funded archive, live chain execution replay, public CAW deployment, owner access or release approval was established. The [review rules](../../review/stages.md) still apply. A reproduction report should name the revision, environment, independently selected pins, whether the operator collected the history, the first refusal or matched roots and which engines ran. Keep raw archives, local logs and credentials out of public replies.
