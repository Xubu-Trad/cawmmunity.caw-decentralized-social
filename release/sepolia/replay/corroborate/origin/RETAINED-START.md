# Can a proposed archive choose its own starting point?

**Priority 1 · [Independent recovery remains on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) / not yet independently witnessed.** No setup, observation, role, log, upload or reply is being requested. The pinned recovery instructions are unchanged. The tests use fictional observations around public Sepolia headers. They cannot establish control by separate people.

**2 January 2027 UTC · [R-07 and S-01](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8305451423).** Each execution read must still pass its own time check. The age can change by one second while the verified header stays identical. Only that derived age is excluded from the identity comparison. All time windows, header bytes, roots and the independent implementation check still apply.

The success line now counts observations. Two covers the earlier beacon and execution observations only, even if another file is available. Only `outside-tip` checks the third observation. The number says nothing about whether the sources are independent. A stop preserves ambiguity between a missing input and disagreement. Keep the original files private and pause. Never retry with fewer inputs to turn a refusal into a pass.

For a newcomer the first question is who controlled the observations **before** seeing this archive. Authenticate a recent finalized beacon reading independently of the builder and proposed archive. A later, separately controlled execution view must have a distinct route and known dependencies. If those conditions, order or the clock cannot be established, stop before reading the proposed history. Local disagreement stays private. Never use this check to replace earlier records.

The reader checks two sets of original observations **before parsing the archive**. A service could supply a perfectly consistent history, two invented observations and receipts for both. The check is useful only when the reader has already authenticated the sources and kept each receipt separately from the offered material. A returning reader must preserve and check [their earlier records](HELD-ORIGIN.md). Never discard a contradiction or use first-time setup to bypass one.

## Public check with no accounts or services

After [preparing the existing dependencies](../REVIEW.md#reproduce), use a disposable Linux environment with only loopback available. From the corroborate directory run the following.

```sh
node --test --test-concurrency=1 origin/retained-start.test.mjs
```

The [tests](retained-start.test.mjs) create their own views, receipts, control labels, clock and temporary listener. The public historical beacon and execution identifiers come from [one earlier example](direct-example/reference.json). The command makes no public network request. The twelve tests include an actual expired header, an offline two-reader comparison and local server fixtures. The first draft of the test read a field before decoding the bytes. The first Geth build used the execution-only module, which lacked the beacon dependencies. The corrected version uses the existing pinned consensus module at `replay/onboard/chain`. A missing cache or a port restriction leaves the affected check untested. Do not open a network connection to make the test pass.

| Case | Expected outcome |
| --- | --- |
| First view without archive data | Derive the observed slot and root, then the later execution height and hash. No trust or history result. |
| Changed bytes with the original independent receipt | Stop even when the replacement is internally consistent. |
| Both an observation and its receipt replaced | The first stage alone can pass. Changing the earlier root consistently still contradicts the later execution proof and stops the full check. |
| Expired, overlapping, optimistic, syncing, substituted chain, repeated controller, changed request or ambiguous response | Stop. No alternative slot, archive, port or service. |
| Missing input, duplicate file, shared permissions or writable handle | Stop with one generic line. The private reader writes no result file. |

### What survived an interrupted save

The execution observer now has the same [seven final directory sync cases](final-sync.fixture.mjs) as the beacon observer and the extracted beacon note. Each execution case makes eight fixed requests to a disposable local server. The test compares the derived note. It does not expect different random salts to match.

| What happened | Possible files in this test | What the reader can conclude |
| --- | --- | --- |
| Success line and exit zero observed | View and matching receipt | The command reported a save. Separate control still needs verification. |
| Final sync failed, cleanup worked | Warning alone | Incomplete |
| Cleanup failed too | Both files and a warning | Incomplete |
| Restoring the warning also failed | Both files, no warning | Incomplete |
| Another file occupied the warning path | That file survived unchanged | Incomplete |
| Process killed after warning removal | Both files, no warning | Incomplete |
| Success output lost | Both files, no warning and exit zero | Incomplete |

In every case with surviving files the reader derived the same note. Once the original observations of the process are gone, reading the files cannot distinguish those outcomes. There is no need to log, sign or upload a participant’s actions. If in doubt, keep the files private and leave the result unconfirmed.

### A real stale checkpoint

The [Helios Sepolia configuration](https://github.com/a16z/helios/blob/088f19ee9066dc5993a8fd1f7f9df38108c911d4/ethereum/src/config/networks.rs#L132-L145) at `088f19ee9066dc5993a8fd1f7f9df38108c911d4` supplied a public comparison value outside the CAW archive. One public [header lookup](https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/headers/0x4065c2509eaa15dbe60e1f80cff5205a532aa95aaa1d73c1c286f7f8535555d4) produced the [saved header](first-evidence/expired-header.json). The test recomputes its beacon root with JavaScript and Geth. Both match the configuration.

Slot **8,628,416** corresponds to 30 September 2025 at 23:23:12 UTC. At the local observation on 1 January 2027 at 00:40:20 UTC the header was **39,489,428 seconds** old. It exceeds this experiment’s 1,785-second limit and predates the supported fork. It stays rejected. The endpoint’s finality flag and the matching identifier do not authenticate the old signature, the source, its time of acquisition or any current chain. This says nothing about how Helios obtains a fresh checkpoint at runtime. No configuration value is installed as a fallback.

## How the check is separated

1. The [existing beacon observer](common-source.mjs) uses six fixed local reads, including genesis, sync state, a repeated finalized header and the finalized epoch boundary. Its private file is `outside-view.json`.
2. The [execution observer](execution-view.mjs) needs its own previously verified node and independently maintained consensus history. It sends eight fixed [Ethereum JSON-RPC](https://ethereum.org/en/developers/docs/apis/json-rpc/) calls to one explicitly chosen IPv4 loopback port. It brackets two `eth_getBlockByNumber("finalized", false)` calls with chain and sync checks. It keeps the projected header fields, query descriptions, times and a fresh random salt in `execution-view.json`. Neither the selected starting root nor the name goes into an RPC request. No credentials, redirects, cookies, retry or fallback.
3. Each observer produces a different local `keep-apart.txt`. Each receipt covers exactly one salted view. The existing guarded save checks writes and directory synchronization. An unmarked file left after an interruption cannot prove that the original save finished. Require the original success line and exit zero. Keep receipts apart from views and untrusted proofs. The program cannot verify possession time or separation.
4. The [offline reader](retained-start.mjs) checks the receipts and compares the native observations in JavaScript. [Geth](native/derive.go) gets only the two beacon messages and the two execution headers stripped of their claimed hashes. It independently derives both identities, slots and the execution height, checks repeatability and requires the execution slot to be one or two before the target. The same committee period must cover the start and target, two epochs apart.
5. The earlier view must finish more than 30 seconds before the later one begins. Both must predate any proposed proof, including 15 seconds of uncertainty at either end. The full check uses [the two-client proof comparison](FIRST-USE.md) to reconstruct the parent under the execution state, verify the occupied starting slot and committee, and follow signed finality forward. The reader rereads its inputs through the same handles, compares their identity, timestamps and contents, and checks expiry again. Results become historical at the first slot time plus 1,785 seconds. No clock override, writes to a trust store, or acceptance token.

## Interface for code review

The source commands are separate from the reader. `common-source.mjs observe-outside PORT` uses a previously trusted local beacon node. `common-source.mjs observe-execution PORT` uses a previously trusted local execution node under separate control. Each expects a different empty owner-only working directory. Never point either at a public service, a stranger’s machine or an unknown local port. Different machines, labels or ports alone do not establish separate control. If any requirement is unknown, stop.

The disconnected reader accepts only owner-only, distinct, regular, read-only files. In a private empty working directory, `node retained-start.mjs observations` checks the first five inputs only. `node retained-start.mjs` repeats those checks before reading the remaining three. No real participant files are needed to run the tests.

| File descriptor | Locally held input |
| --- | --- |
| 0, 3 | Earlier beacon receipt and original beacon view |
| 4, 5 | Later execution receipt and original execution view |
| 6 | [Private control inventory](FIRST-USE.md#private-boundary-of-the-experimental-command) including any shared upstream control |
| 7 | Starting bootstrap |
| 8, 9 | Two complete linked proofs in the order specified in [first use](FIRST-USE.md) |

Require exit zero and the exact stage message. `2 observations checked. No later header or history checked. Original saves and origin unconfirmed.` covers observations alone. `2 observations checked. History agrees with both inputs. No later header checked. Original saves, origin and custody remain unconfirmed.` covers the full check. Treat any missing, interrupted or different outcome as incomplete.

## Optional check against a later observation

**Priority 1 remains on hold / not yet independently witnessed.** This is an additional refusal condition for reviewing an offered history. It changes no recovery appointment, archive format or previously agreed reader.

An archive can show the same old block to both readers. If you already have a later beacon view from outside that history, you can also ask whether both signed proofs reach the **exact checkpoint you saw later**. Fix this requirement in advance. A missing view, different answer or expired window ends the check. Do not fall back to the original two views or silently choose an older epoch.

For review of the disconnected interface, `node retained-start.mjs outside-tip` requires all eight inputs above plus the following.

* Descriptor 6 uses `caw/sepolia/terminal-control/1` and a fourth group, `terminal`. Its random local control labels must be disjoint from all earlier, execution and excluded labels, including any shared upstream. Neither of the two earlier modes accepts this inventory.
* Descriptors 10 and 11 hold the separate receipt and matching original beacon observation from a third independently authenticated control path. Both later views begin more than 30 seconds after the earlier one ends. They can overlap each other. Each must finish more than 30 seconds before either proposed proof begins.
* Both repeated header readings must give the same root at exactly two epochs after the earlier occupied boundary. The execution header must still be one or two slots earlier than that target. Geth checks the earlier pair and the terminal pair in distinct modes. The original mode still advances the earlier slot by 64.
* The reader checks all observations before decoding offered files. It binds the later beacon root, the **epoch sibling** in each signed finality proof and the matching terminal bootstrap to that view. It then requires both existing full verifications, including the actual execution parent link. [Public negative controls and the boundary of this check](alignment/README.md).

Only the exact final line `3 observations checked. History agrees with the earlier and later headers and execution view. Original saves, origin and custody remain unconfirmed.` with exit zero reports consistency. It never grants trust. A replacement observation with its own matching receipt can pass both header calculators but fail this history check. An obsolete, altered or missing inventory must itself be detected outside the reader. Never ask a participant to share it.

## Remaining trust boundary

The observation commands require a complete status line and exit zero in the original run. After a failed save either file, both files or neither can remain. The warning can also be missing. A broken pipe or detected partial write now returns a failure. A discarded successful write may be invisible to the program. Treat silence and incomplete output as inconclusive regardless of file contents. Preserve the evidence locally. Neither a cold reopen nor this comparison can prove that the initial save completed.

A parser cannot tell whether a person controls both sources, a local service proxies a common backend, the operator invented the times, an earlier conflicting receipt was withheld, or a signer or host was compromised. Random labels detect only declared overlap. A node, shell, system log or monitored host can still disclose information. Keep private receipts, files, ports, identities, timestamps and routes off public trackers. If there is no safe authenticated route, keep the hold.

Ethereum’s [weak subjectivity guidance](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) and [light client initialization](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/#initialize_light_client_store) explain why the original trusted point still has to come from outside the history under review. No independent starting point, custodian, recovery, transaction or release follows from this test.
