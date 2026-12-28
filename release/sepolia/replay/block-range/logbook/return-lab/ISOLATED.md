# Can a holder rebuild the Journal offline?

**One operator, two local archive copies, no meeting or new instructions.** The [common notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) still applies. Both source and observer are invented here. This developer test never consumes a volunteer archive, a live endpoint or a private operator report. It does not establish independent custody.

## Why test the page separately?

A local check of money and posts can succeed even when the reading package is missing a file. Our first package omitted `reading.css`. The second included that file but applied a test-only runtime option to output commands. The page could be created and still fail the final save. [Node 24.20.0 refuses fsyncSync with that option](https://github.com/nodejs/node/blob/v24.20.0/lib/fs.js#L1268-L1272). Finding a file after an error is never success.

The final test pins the 43 modules and the stylesheet. It keeps Node's extra file restrictions on the read-only check and uses a separate, unprivileged Linux mount and network view for every reader. The writer keeps the reader's original exclusive open and sync behavior. Its only writable host storage is a new empty result directory. It needs a successful exit, a checked summary and the expected output. No changes to the participant reader or commands.

## Reproduce with fictional records

Use a disposable Linux x86-64 development machine with user namespaces and Bubblewrap available to the ordinary user. The observed environment used Ubuntu 22.04, Bubblewrap 0.6.1, a standalone Node.js 24.20.0 binary, Go 1.27.5, iproute2, util-linux and the existing Go module cache. Use a full LF checkout of this revision and the [module setup](HELD-CHECK.md). From the repository root, with Node and Go already on PATH, run

```sh
umask 077
env -i HOME="$HOME" PATH="$PATH" LANG=C.UTF-8 TMPDIR=/tmp \
  unshare -rn bash -euc 'ip link set lo up
    exec unshare --user --map-user=1000 --map-group=1000 \
      node release/sepolia/replay/block-range/logbook/return-lab/isolated.mjs'
```

Use an unprivileged account with a private local home. Keep release keys, actual archives and endpoints out of this test. A missing program, disabled user namespace, incompatible library layout or absent cache is an incomplete run. Do not use sudo or relax host protections to obtain a pass. Compare a successful exit and the JSON with [the observed result](isolated-results.json). Internal challenges are fresh and never printed.

**28 December 2026 UTC.** Two clean runs with fresh comparison questions started at 13:45:39 and 13:47:29 produced identical summaries. All 44 files in the JavaScript manifest have matching Git blob IDs at [the frozen reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/8a90899caae23809bcbf53d13bddfd853a092549) and [the parent of this test](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/7b97e84ddf7164c0b8c6fa113f7ae5de635e254f). The runner checks SHA-256 of the sorted repository paths and LF-normalized contents with a zero byte following each field. The comparison program and fixtures come from the development branch.

## What is tested

1. Generate two invented names and a common reference. Stop A's history read and B's historical proof collection at different points. Resume from distinct files. The local source handles 76 and 73 calls with retries. Both traces cover the same 68 distinct requests. B reuses six complete proof groups. The test checks for either invented spelling, its byte encoding or its hashed name in requests. It never asks for one name at the source. A full-range request can still reveal the range or be correlated by an operator.
2. Wait until the disposable source processes have exited and the sockets are gone. For each return, mount only that copy's eight input paths read-only. Give each program its own process, mount and network namespaces. Probe the visible Linux mounts. The JavaScript reader has its pinned files. The [second implementation](HELD-CHECK.md) has its Go test binary. Neither gets the checkout, fixture generator, source directory, other reader or other holder's files. Only the test driver can see all of them.
3. Check 17 blocks, 24 receipts, three posts and two names. Examine 36, 36, 39, 39 and 39 storage paths at heights 11, 12, 15, 16 and 17. For the selected name, check two changes of holder with positive credit, stake, direct earnings, rewards and pending amounts preserved across each boundary. Check the two original writers, the recipients when the like and reCAW happened and the later holder when the follow happened. The Journal records image references. This check does not recover external image bytes or test browser rendering.
4. Compare the two JavaScript pages byte for byte by digest. Compare answers to a fresh shared question generated after collection. Require another question to produce a different answer. The second program checks the existing comparison commitment from each archive independently. It does not generate either page or answer.
5. Try four damaged sets with each program. Omit height 12, substitute a different outside reference, exchange receipt pins, then exchange the two 36-path sets between heights 11 and 12. Both programs must refuse every case. Construct a separate JavaScript reader without the stylesheet. The account check must still pass and page export must fail with no output. Recheck the other intact set.

## What still needs another person

The same driver knows the invented source, pins and both stores. Mount isolation cannot witness a real outage, identify a custodian, authenticate the original starting point, or prevent someone with host access from fabricating a run. The exercise does not execute historical transactions, validate live signing, prove controller independence or attest to Sepolia finality.

The open test needs ordinary records and proofs already held by different operators, a reference authenticated independently of the archive and a witnessed return while the original builder and source are unavailable. Retain missing material and dissent as outcomes. Keep routes, roles, times and raw files private. A matching local result never schedules the exercise or clears the release gate.
