# Can the retained responses actually reconstruct the history?

**30 December 2026 · Optional software review with invented data.** The [shared hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains in effect. There is no request to collect files, identify a participant, change readers, restart anything or post individual results.

A folder can have matching checksums and a consistent witness log even if it was prepared with a required proof missing. The [byte comparison](ARCHIVE.md) still answers its original question. The extra check runs the [unchanged reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/transfer-boundaries.mjs) over exactly the bytes that passed that comparison. It requires agreement on reconstructed accounts and history before reporting a match.

## Privacy and scope

* The [Python entry point](replay_check.py) accepts a trusted source checkout as its only argument. It uses the same separate reference directory and private local inputs as the earlier check. It never creates replacement references. The eight retained values cover different stages. The challenge and final record are only available later.
* The [byte checker](archive_check.py) streams by default. In the additional mode it holds the first bounded read in memory, verifies the records again and sends the captured bytes through a local pipe to the [reader process](replay-bytes.mjs). The process receives no holder directory or selection. There is no page, search, provider, upload or output file. The response is one fixed sentence. An interruption, missing input, changed checkout or nonzero exit leaves the result unconfirmed.
* The frozen reader checks both observation points, ordered headers, receipt roots, event history and storage proofs. It derives the transfer boundaries from the events. The final inventory must match the independently supplied digest and the reader's comparison of all accounts. Python then repeats the file check against the original reference bytes and checks the reader modules again.
* Use a trusted, private and stable Linux environment with only loopback visible. The [module list](reader-files.json) covers 26 runtime imports matched to the pinned Git revision. It detects changes to those files. It cannot authenticate a host, interpreter, clock or the origin of the reference. Directory permissions and a network namespace alone cannot guarantee anonymity. Keep terminal output and logs private.
* This is a second check of retained data using the same JavaScript history reader. It does **not** implement an independent execution engine or validate transaction senders. It never chooses a username. It cannot prove pre-outage custody, a reboot, separate operators, a builder outage, authenticated Sepolia finality or permission to release.

## Reproduce with the supplied fictional data only

Use the [existing checkout instructions](README.md#reproduce-without-joining-a-trial). Set FROZEN to the separate, verified checkout at `8a90899caae23809bcbf53d13bddfd853a092549`. Use Node 24.13.0 and Python 3.10 or later in a disposable environment with private temporary space under /dev/shm. Run from the folder containing this note. Do not substitute a participant's files.

```sh
set -eu
test "$(git -C "$FROZEN" rev-parse HEAD)" = 8a90899caae23809bcbf53d13bddfd853a092549
test -z "$(git -C "$FROZEN" status --porcelain --untracked-files=all)"
python3 -I -B test_private_check.py
node interop.mjs "$FROZEN" ./private_check.py
node archive_interop.mjs "$FROZEN"
node replay_interop.mjs "$FROZEN"
```

The [fixture](replay-example.mjs) extends the frozen public photo example with invented log entries and state at seven proof heights. It contains 30 blocks, 30 receipts, two names, four posts and three funded writer transfers. Two transfers carry positive values in all five recorded categories. Unobserved state and transaction roots are placeholders. The first fixture attempt stored zero-valued entries that were absent in the source. The unmodified proof reader rejected it. The corrected fixture keeps those entries absent.

## Local evidence

On Linux with Node 24.13.0 and Python 3.10.12, the six earlier Python groups, receipt checks and eleven-file suite passed. The [combined check](replay_interop.mjs) exercised two histories with equal amounts at each comparison point and different final owners. A local selection is used only in the fictional fixture to confirm this distinction.

| Expected outcome | Observed |
| --- | ---: |
| Reconstruct two local copies, a different history against its own references and the untouched first copy again | 4 matches |
| Reject missing, shared or wrong reference inputs, a different history under the first references or missing reader code | 5 stops |
| Reject a changed chain identifier or missing block, receipt group, program proof or terminal storage proof | 5 stops |
| Reject an omitted proof at each of six earlier heights | 6 stops |
| Reject a conflicting earlier observation, wrong ledger result or wrong cross-account comparison | 3 stops |

All 14 cases in the last three rows passed the byte-only check with freshly computed, internally consistent file receipts. The history check rejected every one. The separate byte suite also passed nine positive controls and 64 refusals. These are software checks by one operator. A wholly replaced valid history accompanied by its own replacement references can still pass. A genuinely outside reference, separately held ordinary archives and independent observation remain necessary.
