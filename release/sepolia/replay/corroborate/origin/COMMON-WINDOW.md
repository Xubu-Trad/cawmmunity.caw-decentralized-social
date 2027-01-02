# Sepolia · four public epochs, one local choice

31 December 2026 · Research in [#115](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115). The builder-offline exercise in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) and [#116](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/116) remains on hold. No volunteers, private records, meeting or cutoff are requested here.

**Later on 31 December.** [The next direct comparison](DIRECT.md) finished at 21:17:44 UTC with 97 seconds left on its local clock. All four earlier refusals below stand. A [separate historical test](BOUNDARY-RESTORE.md) repeated the last two committee changes after omitting the older bootstrap file. That test still required a previously held receipt. Neither check establishes who controlled an earlier source or supplies an independent witness.

## What a reader can check

A provider sees the same query for all four candidate checkpoints at a given finalized head. The download process takes no slot, receipt or name. A disconnected reader checks a choice it retained earlier. A matching answer from both servers is insufficient.

1. Keep the previously authenticated period boundary and the newer external finalized header with its bootstrap separately from the downloads. A reader with neither must obtain them independently or stop. A newcomer cannot manufacture trust from this repository.
2. Compare a prior held committee through two rotations with the committee proved at the newer root. Require the same finality result from both starts in JavaScript and Go. A Geth header decode also binds the execution hash, height and state. A gap of two periods is the only supported span in this experiment. Stop on missing transitions, an unsupported fork or a different committee.
3. For finalized slot **F**, the network reader always requests eight storage words for the four slots **F − 32, F − 64, F − 96 and F − 128**. Each pair is a timestamp and a parent beacon root from the [EIP-4788 history contract](https://eips.ethereum.org/EIPS/eip-4788). Check all eight against the proved execution state, the contract code hash and the expected slot times. The locally retained root must match its exact slot. Even an unrelated stale cell stops the entire window. A skipped block can make a window unusable. The reader never substitutes a nearby root for the selection or requests just one row in the common download.
4. Use only a later signed attestation. Both downloads must fit within 90 seconds together. Apply the local clock bound to observation order, slot time, signature time and expiry. At completion the target must be under 30 minutes old and the chosen root under one hour. An explicit historical replay cannot become a current check. These are conservative application limits, not Ethereum weak-subjectivity rules.

See [Ethereum's weak subjectivity guidance](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/), [Gloas light client rules](https://ethereum.github.io/consensus-specs/specs/gloas/light-client/sync-protocol/) and the [Sepolia configuration](https://github.com/eth-clients/sepolia/blob/main/metadata/config.yaml). The old chain starts with example identities and policy. Local timestamps, pins, reported control boundaries and the Git publication order do not authenticate the initial origin. Sparse history checks cannot establish full intervening block availability or reconstruct a username.

## What the four entries prove

In [the independent review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8249729942), the reviewer reproduced 315 tests at `a6ee99af8fd1833736ef18efd02088363a8ae792`. They also showed why a skipped slot matters. In the output, `verifiedEarlierRoots: 4` counts four timestamp and parent-root pairs verified against the execution state. For an entry with `anchors[i].slot = s`, the expected storage timestamp is the time of **s + 1**. Its value is the parent beacon root. If **s** had no block, the parent can be earlier than **s**. The field labels the query position. It does not certify that every nominal slot was occupied. See the [EIP-4788 description of missed slots](https://eips.ethereum.org/EIPS/eip-4788#specification).

The reader checks the selected header separately and requires its root at the selected position. A mismatch stops the comparison. An unselected earlier parent at a valid timestamp can pass. An old timestamp anywhere still fails. The regression test builds an invented, nonzero storage table and account proof and checks those three cases with the ordinary proof verifier. That invented state has no finality evidence.

Only the *delivery* requests omit the local selection. A reference bootstrap lookup can expose the chosen root to a shared provider. Timing, network information, the four candidates and overlapping infrastructure further limit privacy. No route count, hash or header proves separate control, a historical acquisition time or anonymity.

### Testing an exact deadline

In an externally disconnected environment with the pinned dependencies, run the following from this directory.

```sh
node --test --test-concurrency=1 --test-name-pattern='unselected skipped|exclusive deadline|synthetic timely' common-window.test.mjs
```

The test creates two **synthetic** linked download responses in memory. It combines the third example with the parent headers recovered later, as if both had arrived together. It changes the clock only inside that test. There is no clock control in the reader, and the original files, observed failures and historical-only supplement are unchanged.

The complete reader accepts the synthetic pair at the last second before expiry, including a check that starts and finishes in that second. It refuses a start before the download finishes, a start or finish at the deadline or one second later, a clock reversal, or explicit use of the late supplement in current mode. Each original pair is checked against its own deadline unconditionally. The deadlines use the earlier of the two age cutoffs, less the allowed error.

On 31 December, the full externally disconnected run passed all 318 tests in 53 files with Node 24.20.0 and the pinned Go environment. The separate `reopened-example.sh uncertain` check refused a 14-second observation with a 15-second bound. This follow-up changes only the tests and this document. The original reader code and preserved samples are unchanged.

A simulated success is a test of the software. It provides **zero** outside confirmations. The packet shape alone cannot show that the parents were actually retained in time. All four original public windows have expired. The nine changes in the third example remain a historical check only. Neither the starting checkpoint nor separate custody has been established.

## First public attempt · refused

A third service's HTTPS key differed from the existing ethPandaOps pin. The three-service check stopped. No pin changed. A distinct, deliberately overlapping sample used the existing ChainSafe and PublicNode keys. Its [selection](common-window/selection.json) was published at `27295c29ffe7dec56cef74ba8d69344b8aca9e5c` before obtaining the later packets. The two delivery paths use PublicNode and Lodestar/Tenderly. These are **one operator's observations**, with overlap between the reference and delivery paths.

The seven earlier transitions replayed from `fe6c8ac3b41a1301f42bba41984459c4acf6f7fe`. The first fresh comparison at 02:30 UTC failed even though the chosen slot 11912416 matched on both routes. For finalized slot 11912480, the cell for 11912448 held time 1798584696 instead of 1798682988. A later diagnostic rechecked signatures and execution on both paths before rejecting the stale proof window on each. Neither a transport error nor a missing dependency counts as that refusal. All three normalized public inputs are here. No private inputs were used.

| File | SHA-256 |
| --- | --- |
| [reference](common-window/reference.json) | `be1d10f5c78cb4db23d445d1e1a4fcc339426bec5ed165e902e58846af871ef7` |
| [publicnode](common-window/publicnode.json) | `56b3f8df70c4e2015191a28daf5201139c68891ce8514bb66d00fe091f874bd6` |
| [lodestar](common-window/lodestar.json) | `ffd09070f8d09d47bab4026f9a0e4ae0007db0ef4ff9af1c421fae2a332b8c5b` |

From a trusted checkout, prepare the locked `integration/local-console` packages without install scripts, and the pinned Go modules in `release/sepolia/replay/{geth,onboard/chain}` before disconnecting. Linux, Node 24.20.0 and Go 1.27.5 were used. In this directory, in a disposable disconnected environment with no non-loopback addresses, set `GOPROXY=off GOTOOLCHAIN=local GOWORK=off CGO_ENABLED=0` as exported variables.

```sh
node ../review-check.mjs
node --test --test-concurrency=1 common-window.test.mjs
node common-example.mjs prior
node common-example.mjs historical
```

The last command **must exit 2 with BOTH_GAPS** for the first window. A missing reader, another error, or a success is a discrepancy. `current` must also refuse expired evidence. No test result here accepts a checkpoint as independently held.

## Private use is optional and local

There is no connection to the Journal, sign-in or recovery coordination. A third party may distribute exactly the same public files to every reader. A reader who contacts a service directly still reveals network metadata and timing. Batching does not make a network connection anonymous. Never post a control map, receipt, digest, path, IP address, timestamp, screenshot, wallet, archive, or identifying information for this process.

* Ordinary network machine, unrelated to the holder. In a fresh empty folder run `node /path/to/common-download.mjs linked-window` for the immediate parent check described below. `public-window` retains the original one-slot rule. Only public Sepolia reads are made. Distribute the unchanged pair, never a tailored response. Sites and wallets are unnecessary. Public example commands are separate from private intake.
* Disconnected Linux machine. Use an empty private directory (0700, regular single-link files 0600, owned locally). Use compact UTF-8 JSON with one LF, no duplicated keys. The accepted file names and exact fields are below. Keep dependencies, source, logs and backups outside that directory. Do not reuse the example as independent evidence.
* `prior.json` is the independently held light-client bootstrap at the start of the period two periods earlier. `reference.json` is a separately authenticated observation with fields `schema` = `caw/sepolia/window-local/1`, `chain` = 11155111, `error` (1–60 seconds), `began`, `at` (integer Unix seconds), and the original canonical finalized `header` and `bootstrap` responses. No member labels or endpoints.
* `policy.json` has exactly `method` = `outside`, `error`, `heldAt` for the earlier boundary, `prior`, `recent` and `referencePin`. Each anchor has `slot` (number), `root` (0x-prefixed beacon root) and `digest` (lowercase SHA-256 of the corresponding compact bootstrap plus LF). `referencePin` is the separately retained SHA-256 of the entire reference file. Externally establish provenance, independence, timestamps and clock error before use.
* `controls.json` has `schema` = `caw/sepolia/local-control/1`, `chain` = 11155111 and three nonempty arrays `earlier`, `fresh` and `excluded` (builder, archives and delivery dependencies). Represent shared control with the **same** random 32-byte local label in unprefixed lowercase hex. Unknown control means stop. Repeated labels stop the check. Random labels cannot prove independence. Never derive them from people's names.
* Before receiving the later packets, run `node /path/to/common-private.mjs reserve`. Keep `receipt.json` here. Move `keep-apart.txt` entirely to independent offline storage before importing `publicnode.json` and `lodestar.json`. Feed the separately retained line to `node /path/to/common-private.mjs current` through standard input. The private command accepts no root, name, control label or pin on the command line. Keep all results local. If anything differs or is late, stop. Never change the clock, invent a separate source or relabel a failed attempt.

**Still open** — external authentication by a separate source, separately held ordinary archives, independent witness, private agreement on procedure and stop rules, recovery with the builder offline, the 14 specification decisions and community agreement. No Sepolia deployment, signing, funds or change in operator authority.

## Second preselection · clock handling

The [next selection](common-window/return/selection.json) at slot 11912544 was published in `59d59c37b6e002453b8f24fa6d297eb10da13707` before another head was read. Immediate public reads stopped at the time checks, including signatures observed only two and three seconds into a slot. No failed read was saved as a valid observation.

A separate public example command `held-public-window` records **both** actual arrival and the time the packet is first used. Reject any signature dated after the original arrival. Hold a new response in memory for at least 16 elapsed seconds on a monotonic timer. Require 16–30 seconds of wall time as well. Apply the original 15-second margin before requesting any further evidence, retaining the original 90-second total, preselection, interval and expiry. Never backdate or repair a refused packet. The held format is excluded from private verification and cannot be combined with the immediate format. These times are local assertions for testing, never independent time evidence.

### Outcome at 03:01 UTC · refused again

The separate method was published in `23a2d673c4897298ea77ee74957428d65b188486` before retrieving these two new later responses. Both arrived at 1798686080 and were held until 1798686096. Each route verified the committee transitions, finality and execution header before the history comparison failed. For finalized slot 11912640 the chosen root at 11912544 matches. But the timestamp for slot 11912576 is 1798586232 instead of 1798684524. The all-four rule therefore rejects both packets. A stale cell alone cannot establish why the expected write was absent. No attempt to substitute a neighbor or promote either sample.

| File | SHA-256 |
| --- | --- |
| [reference](common-window/return/reference.json) | `ef3f0515c7ce47043e53a7707a2c0973e837b4f8303553b7ccd780d1eeadd767` |
| [publicnode](common-window/return/publicnode.json) | `d1a0cbbe2a2e4505b8b709b25b2df8e4082126960599eae8d49b915cc110e5c0` |
| [lodestar](common-window/return/lodestar.json) | `9ba82ff2ed54a3fca14244732ebc8139822d451da91c8ccd8431145e826c658d` |

Run `node common-example.mjs historical return` in the same offline environment. Expect exit 2 and `BOTH_GAPS`. A fresh run after expiry should stop earlier in `current` mode. Separate custody, the independent starting point and funded history remain unverified.

## Taking an observation on a separately operated node

This optional path connects the existing [operator checks](operator.mjs) to the private reader. It is for a reader **already running their own separately initialized Sepolia node**, with the [Beacon API](https://ethereum.github.io/beacon-APIs/) on IPv4 loopback. Never expose the service on the internet for this. Do not use a local forwarder backed by the archive being checked. A host, client label, status flag or second URL cannot prove independent control. A new reader still needs an authenticated trust source.

1. On a trusted Linux machine with a checked clock (error at most 15 seconds), use a new empty 0700 directory. Run `node /path/to/common-source.mjs observe 5052` only if 5052 is the node's actual local API port. No discovery or remote fallback. The tool asks for genesis, sync state, finalized headers, the two-epoch lookback header, head finality checkpoints and the current bootstrap. It repeats the operator checks after the bootstrap. On an unsupported schema, changing finality, missing lookback, optimism, stale head or unknown origin, stop.
2. Keep `source.json` and `reference.json` local. Retain `separate.txt` on separate offline storage before any later delivery. It is a salted file pin. Never paste the line into a shell argument, chat, issue or form. An editable pin next to a file cannot prove earlier possession. No output from this tool proves a trustworthy clock, an operator's identity, separate custody or the authenticity of a starting root.
3. Offline in a private directory containing only the two JSON files, run `node /path/to/common-source.mjs current < /separate/offline/location/separate.txt`. Verify the exact retained bytes and bounds. Only then use the unchanged reference with the earlier independently held period boundary and private procedure above. The [optional preparation step](#checking-two-separate-notes-offline) can calculate the policy without copying digests by hand. The reader must establish the expected root and control relationships independently. Historical comparison uses the explicit `historical` mode and never grants current status. Stop on any uncertainty.
4. To reproduce the software checks, enable only loopback in an otherwise disconnected disposable Linux namespace. Run `node --test --test-concurrency=1 common-source.test.mjs`. These cases use **simulated** loopback status and published headers. They check the handoff, changed and stale data, exact request scope and private refusal output. No operator or rehearsal evidence is requested.

The project continues to hold collection. No archive, name, private route, contact detail, device identity, exact observation time, screenshot or participant-specific pin should be sent to a developer.

## Third selection and a skipped slot

[Selection before the later observation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/2f2e0cc0a134e53e126eaa441d902e970fe711ba) fixed the root at 11912672 and required finality at exactly 11912736. The unmodified current run **refused**. Its one-slot rule expected execution at 11912735. Both downloads reported 11912734. The `executionTiming` field in `node common-example.mjs provenance` compares both pinned downloads against the one-slot rule. The expected timestamp was 1798686420 and both reported 1798686408, 12 seconds earlier. See the [original decision](common-window/fixed/verification.json). This explains the historical discrepancy without revising the acceptance rule. Preserve this refusal, including when replaying the original packet after expiry.

A separate, **historical only** diagnostic obtained the two immediate parent headers later by public root. Each header has slot 11912734. JavaScript and Go separately recompute its SSZ root, compare it with the signed finalized header’s parent, bind the exact execution hash to the proven branch, and require both the time for 11912734 and the exact preceding beacon root in that execution header. Limit this path to an immediate parent one or two slots earlier. Arbitrary slack, a nearest block and an execution block from a different beacon branch are all unacceptable. The original direct and private readers keep their earlier bounds.

With that extra historical input, the two readers agreed on execution block 12446611, all four timestamp/root entries and two further committee changes after the earlier seven. Both routes returned the **same** signature at slot 11912801 with 407 participants. This counts as one observed update. The two data routes overlap. It gives no proof of initial trust, elapsed time or independent operators.

| File | SHA-256 |
| --- | --- |
| [reference](common-window/fixed/reference.json) | `bc63b99328d9a29cf78c49798209345840e8139aeeae79ab7d6302fd3c957f5f` |
| [publicnode](common-window/fixed/publicnode.json) | `d77d925d1803b69adf985d4eeac27273bd0e2a0211560ebe6a9e67e0a7df5928` |
| [lodestar](common-window/fixed/lodestar.json) | `d2fb055e883109593063071280066a5ab8a5cd7a92c9e4adccbe70f18c3b93fc` |
| [parents](common-window/fixed/parents.json) | `f2b9be079e3856fed57fc46329ea20fe37a09a6ee19714a8c9ab2cde32fe4b67` |

Offline, run `node common-example.mjs historical fixed` (original refusal, exit 2), then `node common-example.mjs historical parent` (compare with [the supplement](common-window/fixed/verification.json)). `current parent` is forbidden even if the clock would permit the original packet. Do not use the supplement to qualify an archive or start a new reader. Never change an old packet or its clock to manufacture a timely result.

### What arrived later?

[Review R-02](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8255385970) found that the historical result for the supplemented packet is identical to a hypothetical result in which the parent headers travelled inside both downloads. **If all you kept was the result, you cannot tell the two histories apart.**

For this public example only, run `node common-example.mjs provenance` offline. It reopens the pinned selection, reference and two original downloads. It must reproduce the specific finalized execution refusal **before** reading the separate parent file. It verifies that file, reopens the public inputs and reports the historical result alongside the original refusal and the digest of each input. A missing tool, other error, changed digest or changed original outcome stops this command. The original `historical parent` output is unchanged.

Keep the raw packets, later supplements and any independent evidence of receipt separate. A digest lets another reader compare files. It promises nothing about when a file arrived. A deadline refusal today also gives no explanation of what happened in the original interval. Dates in this example have no independent attestation. Do not put private material in this public diagnostic.

## Fourth selection with the immediate parents included · refused

The first [selection file](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/357ea9db82497ff342c7d86d7da4356ad4a32e70) repeated the full observation digest in the bootstrap field. The check stopped before download. The [correction](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/4b34364bfb24ae680c43a5171dd655275e0ef2df) changed the bootstrap digest and recorded that mistake. It retained the same slot, root, complete observation digest, 64-slot separation and limits. The corrected file was read back at 03:37:06 UTC, before the public downloads at 03:46 UTC.

For `linked-window` each route asks for the immediate beacon parent by the public finalized header's parent root, regardless of which epoch a reader is checking. The same signed parent commitment and all eight storage words must verify. A late parent file cannot override this. `held-linked-window` also keeps the 16-second public hold from the second example. The private reader refuses both public hold formats. It now checks that the two download files still contain the same bytes after offline verification.

Both paths returned the same signature for slot **11912931** and the same finalized slot **11912864**. The immediate parent was at **11912863** and the execution block was **12446722**. The selected reference **11912800** matched on both paths. The fourth pair still held timestamp **1798588152** for slot **11904546**. The required timestamp was **1798686444** for slot **11912737**. The current comparison stopped with `BOTH_GAPS` before expiry. No replacement epoch or late supplement.

The field `missing.slot: 11912736` labels the candidate parent in this lookup. The [history contract](https://eips.ethereum.org/EIPS/eip-4788#specification) is queried at the **following** slot’s timestamp. Slot 11912736 itself was finalized in the third example. The gap concerns the entry for timestamp 1798686444. It cannot establish that 11912736 was skipped. The same convention applies to [`olderSlot: 11904545`](common-window/linked/verification.json). That parent label corresponds to the stored timestamp 1798588152 at the following slot, 11904546.

* [Retained selection](common-window/linked/selection.json) and [result including exact file digests](common-window/linked/verification.json).
* Inputs for offline reproduction · [reference](common-window/linked/reference.json), [PublicNode](common-window/linked/publicnode.json), [Lodestar](common-window/linked/lodestar.json).
* `node common-example.mjs historical linked` must exit 2 with `BOTH_GAPS`. At or after 04:02:33 UTC on 31 December 2026, `node common-example.mjs current linked` must exit 2 for expiry before using those older responses as a current return.

The original seven changes and two further committee checks are relative to the retained example. One operator observed overlapping public sources. There is no witness, externally authenticated starting point, archive custody result or release decision here.

## Outside observation without a lookup by root or slot

This optional reader is for someone who **already** has a separate, independently authenticated Sepolia node and a checked clock. It creates the five-field recent note for file descriptor 4 below. There is no participant request, collection, new ceremony or release authorization. [The recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) continues.

Why a second command? The normal `observe` command above needs a bootstrap by root and a lookback by slot to check a local export. An outside observer only needs to check a current finalized point. The new `observe-outside` command never receives the reader's choice, a target root, a name or an archive. Every successful observation makes the following six GET requests in this order.

1. `/eth/v1/beacon/genesis`
2. `/eth/v1/node/syncing`
3. `/eth/v1/beacon/headers/finalized`
4. `/eth/v1/beacon/states/head/finality_checkpoints`
5. `/eth/v1/beacon/headers/finalized`
6. `/eth/v1/node/syncing`

See the [Beacon API](https://github.com/ethereum/beacon-APIs/blob/master/beacon-node-oapi.yaml), [sync status](https://github.com/ethereum/beacon-APIs/blob/master/apis/node/syncing.yaml) and [finality checkpoints](https://github.com/ethereum/beacon-APIs/blob/master/apis/beacon/states/finality_checkpoints.yaml). Only use a non-forwarding local service on IPv4 loopback. A proxy may send requests elsewhere. The host can see request times and a failed observation may stop early. No discovery, redirects, network fallback, retries, selection lookup or bootstrap fetch. A different port number does not establish independence.

**What the service can infer.** A fixed query conceals the reader’s earlier choice on this path. The service already knows the finalized root and slot it supplied, the connection and the timing. If the sixth request and the reader’s last observation fall in the same clock second, the service may be able to reproduce every byte of `recent.json`. It cannot tell from those requests whether offline extraction succeeded. Treat the note as potentially linkable. Never post it, its hash, the view, the pin, screenshots or exact observation times. No anonymity guarantee follows from the six reads.

**Optional local steps for a trusted operator**

1. Use a private Linux account with a separately checked clock accurate within 15 seconds, a trusted working directory and Node 24. In an empty 0700 folder, run `node /path/to/common-source.mjs observe-outside 5052` only if 5052 is the chosen local API port. Require a successful exit and the local-only status. Keep the 0600 `outside-view.json` private. Retain `keep-apart.txt` separately before relying on the view. It binds the exact bytes and a random salt. It cannot authenticate itself.
2. In a disconnected Linux environment, prepare a different 0700 directory containing only the original `outside-view.json`. Keep the other file outside that directory on separate trusted storage. Run `node /path/to/common-source.mjs extract-outside < /apart/keep-apart.txt`. Input files must be owner-only regular files with just one link. Use only `recent.json` produced after a zero exit and `LOCAL NOTE ONLY`. It contains schema, chain, observation time, slot and root. Never forward the raw view or its pin. Keep even the smaller note off public channels. If any check or write fails, keep the materials private and disregard that output.
3. Only use this note in the existing preparation step **if** provenance, independent custody, startup trust, continuity and the time bound have been checked separately. A single reader running both commands against the same node fails this requirement. If a separately authenticated route is missing, stop. These files cannot distinguish two operators from one or detect a false local clock on their own.

**If a command stops.** A directory containing `UNCONFIRMED.txt` or a `.pending` file is unusable. Keep it private and use fresh inputs in a different empty working location. Never remove just the warning or salvage a matching file. The two outside commands write and sync the warning first, stage new files exclusively, check time and content again, link without replacement, then check the final names. A caught failure attempts to withdraw only links from this attempt that still identify the same files. A forced stop can leave valid-looking data beside the warning. If the last directory sync fails after the warning was removed, the tool attempts to restore the warning without replacing anything. Even a caught error can leave complete files **without** a warning if restoration and withdrawal both fail.

**Check the same original invocation for both exit code 0 and the entire corresponding line.**

| Command | Required output |
| --- | --- |
| `observe-outside` | `LOCAL OUTSIDE VIEW ONLY. Retain the pin separately. No trust claim.` |
| `extract-outside` | `LOCAL NOTE ONLY. No sender, origin or custody authenticated.` |

If either observation is missing, keep that run unconfirmed, even if a later run produces identical bytes. Never share the output or collect someone else’s logs to prove completion. A process can die between removing the warning and reporting completion. A copied file omits directory context. Single-writer local storage, hard links and directory sync are required. A hostile host, actual power loss, a changed clock or a forged origin cannot be ruled out this way.

**What is checked**

The reader checks Sepolia genesis, sync and execution status, forward head movement or a stable head, and two matching canonical finalized headers. It recomputes their message roots and compares the finalized epoch and root against the intervening state. A skipped boundary, changed header, optimistic state, ambiguous or oversized response, uncertain time or mismatched file stops the read. Sampling allows at most 45 seconds. The timestamp in the output is the last sync read. The full sample and extraction must fall inside the existing age policy, strictly before 30 minutes from the finalized slot including the 15-second error allowance. Extraction has no historical override. Later preparation still requires the held earlier boundary, a matching independent local reference and the existing checks on shared dependencies. The finality readers and committee rotation checks remain necessary.

For a reproduction with no live data, run `node --test --test-concurrency=1 common-source.test.mjs operator.test.mjs` from this folder in a Linux environment with only loopback active. The controls construct two different headers behind the same six paths, reject the disagreeing note in the unchanged intake, exercise the exact expiry second and check file protections and terminal output. They establish program behavior alone. A compromised client could supply an internally consistent fabrication. These tests cannot supply a recent independently authenticated starting root.

**31 December 2026 UTC, before the R-02/R-03 follow-up.** In a disconnected Linux test environment with loopback, all 16 focused checks and the full set of 322 checks in 53 files passed under Node 24.20.0. The separate clock control refused a 14-second observation with a 15-second bound. No external node, separately held observation or live recovery was involved in these results.

### Rechecking the interruption and history findings

**31 December 2026 UTC.** After [ahdmesh’s review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8255385970), all 19 focused checks above and all 22 checks in `common-window.test.mjs` passed. Both sets are included in the 326 checks across 53 files that passed together on Linux with only loopback enabled, Node 24.20.0 and Go 1.27.5. The separate 14-second clock example still stopped with a 15-second bound.

* Exactly 45 seconds of monotonic sampling is within the limit. One additional nanosecond fails, even when the wall clock still shows the same second.
* The interruption tests force clock errors on staged and linked files, simulate an abrupt exit and preserve unrelated data. They also exercise final sync failure, blocked withdrawal, unavailable warning restoration, a competing marker, process termination during sync and a lost success line for both outside commands. Test files are fictional. Failure to observe the final exit still means **stop**.
* The third historical packet refuses without the parents. Running `node common-example.mjs provenance` shows the original refusal, then records the separate supplement and the nine historical transitions. It cannot establish when someone held a file.

These are local results. There is no new live root, external custody or change to the hold.

## Checking two separate notes offline

This is optional research for an operator who already has suitable material. It does **not** reopen the funded-archive exercise or change its instructions. Do not solicit personal information, new files or confirmation in an issue. No return is possible without independent trust established outside the reader.

[The preparation step](common-prepare.mjs) checks the local node export alongside two observations kept outside the working folder. The earlier note constrains the old bootstrap. The recent note supplies an expected finalized slot and root independently of both the local node and either later delivery. The separately retained local file pin binds the exact local observation. The computer calculates the bootstrap digest and the entire reference digest separately. An archive operator cannot supply every input and have the result count as independent.

Requirements for this optional path on disconnected Linux:

1. Verify control, the clock bound (15 seconds), storage and the origin of each record separately. If either note, the local node or the prior boundary came from a shared or unknown dependency, stop. Printed fingerprints and local timestamps cannot establish provenance. No person or server is enrolled as an authority.
2. Use a fresh owner-only directory with exactly four private regular files, `source.json`, `reference.json`, `prior.json` and `controls.json`. Keep the original files safe separately. Use the shapes above, with at least two distinct random dependency labels in `fresh` for the local source and outside observation. Preserve all common dependencies in the assessment. Never invent labels to clear a conflict.
3. Retain three private regular files elsewhere. All files must be single-link, owned by the reader and inaccessible to other users. Use compact UTF-8 JSON with one final LF for the two notes. `heldAt` and `observedAt` are integer Unix seconds.
   * Standard input is a note with exactly `schema` = `caw/sepolia/retained-boundary/1`, `chain` = 11155111, `heldAt` and `prior` (the earlier slot, root and bootstrap digest as above). Use the independently held record from the first hour of the old period.
   * File descriptor 3 is the unchanged `separate.txt` from the local source, one lowercase SHA-256 line. It is different from the later reservation pin.
   * File descriptor 4 is a note with exactly `schema` = `caw/sepolia/outside-recent/1`, `chain` = 11155111, `observedAt`, `slot` and `root`. Use a separately authenticated reading of the **same** recent finalized epoch. Do not derive this from the other files.
4. Using private local paths and ordinary shell redirection, run the following command. No root, name, label or digest is a program argument. Nothing is printed except a fixed status. No network calls.

```sh
node /path/to/common-prepare.mjs < /apart/boundary.json 3< /retained/separate.txt 4< /outside/recent.json
```

Only an exit code of zero with `LOCAL POLICY ONLY` permits the next local step. Keep `source.json` separate and copy the other three inputs together with the new `policy.json` to a new offline folder for `common-private.mjs reserve` **before** later downloads. If preparation fails, do not use any output in that directory. The tool neither rewrites earlier notes nor grants initial trust. No observation, path, pin, local result, identity or clock reading should be posted.

`node --test --test-concurrency=1 common-source.test.mjs` covers a fictional file handoff with a simulated clock, altered pins, crossed roots, shared controls, time limits and fixed refusal output. An exact simulated pass confirms file handling only. It cannot establish that a person held any particular data.

## Public source stop at 03:53 UTC

One final public example on 31 December 2026 stopped before a bootstrap or later download. At [the tested revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/c10c3c14c45e6db16f90bf453ee35d827b7f0730) the message `different checkpoint services` covered an optimistic response, different finalized epochs or different roots. No observation file was saved. The exact cause is unknown. There was no substitute source or retry.

The revised public comparison reports invalid data, execution optimism, different epochs and different roots at the same epoch separately. It stops in all four cases. A public service discrepancy alone cannot establish a fork. The private program continues to return a fixed generic error without any such details.
