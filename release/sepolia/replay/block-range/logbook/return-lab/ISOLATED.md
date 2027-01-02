# Can a holder rebuild the Journal offline?

**Priority 1 · Independent recovery is on hold / not yet independently witnessed.**

**One operator, two local archive copies, no meeting or new instructions.** The [common notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) still applies. Both source and observer are invented here. This developer test never consumes a volunteer archive, a live endpoint or a private operator report. It does not establish independent custody.

## 2 January 2027 UTC · Two distinct questions

[R-06](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8300445187) reproduced the **fictional** 32-file lesson at `05a6e411` and its five tests. The reviewer distinguished a personal reading of Japanese from supplementary AI-assisted comparison of English. The browser observations have setup and isolation limits explained in the review. This is useful independent feedback about software. It provides no pre-outage custody or witnessed recovery.

* **Does the file match?** The page compares the selected practice file with the fixed length and SHA-256 on the page. The displayed name of the file is irrelevant. A complete copy can remain after an interruption.
* **Did saving finish?** The only relevant terminal is the one that ran `save-example.mjs` to create that file. The same run must have produced both the exact message below and exit status zero. If you just received a file, this remains unknown. Keep it unopened. Do not ask anyone to send a log.
* **Does matching output establish ownership?** No. Two fictional histories with different final holders show the same amounts. Replacing both a history and its references can make the new pair agree. The original references continue to reject that replacement. [The fee walkthrough](ONE-NAME.md#who-got-the-4000) separates the direct payment, the pool allocation and the net change in credit.

### Local recheck of the wording and the receipt breakdown

**Priority 1 · Independent recovery is on hold / not yet independently witnessed.** One operator used only the published fictional records. The input and the 32-file list are unchanged. No collection, booking, delivery, restart or cutoff is scheduled.

| Check | Result in this revision |
|---|---|
| Node 24.20.0, offline 32-file copy | Expected last line and exit zero. All 32 file hashes unchanged. The example still ran with no supplied name. |
| Full checkout, one-name tests and reader | 5/5 and 37/37. A changed final holder produced the same five rows of amounts using substituted references. Retaining any one of the three old references stopped the substitution. |
| Normal and interrupted command runs | Same local answer. The resumed copy reused six proof groups. Neither source received the name. Neither run demonstrates a physical outage. |
| Browser exercise in English and Japanese | Edge 159 and Firefox 146 used file mode. WebKit 26 used the local intercepted route. Each checked 390×664, 390×844, 820×1180, 1440×900, 320×720 and 844×390. No additional page requests, script errors or dialogs were observed. |

The browser input was the 57,308-byte practice page rendered from the fixed records and checked against the published digest. This run did **not** observe the original save. A restricted Edge launch stopped before opening the page. The standalone rerun completed. These checks cover wording, result visibility, totals, empty files, altered bytes, read failure, reset and language changes. They are not a human translation sign-off, physical device trial, browser isolation audit or power-loss test. The earlier file handoff procedure and frozen reader remain unchanged.

## 29 December 2026 UTC · Can the person actually read the result?

[Independent review R-03](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8168943888) used a separate Python reader to check ten wallet counter observations against seven supplied state roots. The two examples share earlier blocks. The reviewer also reported two successful offline Journal runs on [the earlier revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/5912f395ed2cc8229e5c9332363478cf1d794d1b/release/sepolia/replay/block-range/logbook/return-lab). The separate runtime control found a page on disk after a failed save. That matters to someone who has lost their original interface.

| Evidence | What it tells a returning reader |
|---|---|
| [R-02](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8149226410) reconstructed 368 values | The accounting can be checked from the supplied records in two invented histories. |
| R-03 checked the other ten observations | For histories A and B the contract counter in storage slot zero read 1, 1, 4, 4, 4 at blocks 11, 12, 15, 16, 17. These are state proofs. The example assigns the counter by height. The calls that caused a change remain unproved. This counter is distinct from the Ethereum account nonce. |
| R-03 reported two offline runs | A second environment could repeat the example. It used a provider-modified Node 24.24.0. Expected values were visible during inspection. We have the reviewer's report and have not audited their separate code. Their additional system-call observations were separate from their unmodified runs. |
| The [new local checks](page-results.json) | A failing process can leave a page whose bytes match the successful page exactly. The new test keeps failed bytes out of the final location. A child that exits after flushing all its bytes but before reporting success also leaves only a private provisional file. The test rejects a retry in that nonempty directory and verifies a fresh attempt. |

The five retained test groups overlap. Counting them as five separate histories, calling all 378 observations reconstructed or using these exercises as evidence of separate custody would exceed what was checked.

### When a save counts

This is a developer test. It does not change the 44 reader files, setup revision, witness commands, public Journal, real accounts or the process for volunteers.

1. Give the frozen writer a fresh private staging directory. Only the staged file can appear there. Wait for its exit and validate its summary.
2. The [handoff](deliver-page.mjs) requires a single private regular file, checks the view and the digest of this fixed test page, then uses a [hard link](https://man7.org/linux/man-pages/man2/link.2.html) to avoid replacing an existing file. Remove the staging link, [sync the directory](https://man7.org/linux/man-pages/man2/fsync.2.html) and reopen the final page. Require identical bytes.
3. Exercise the actual permission-mode failure in the pinned Node runtime with the same frozen page writer. Require exit 2 and a byte-identical staging file. Require that no final page appears. The old data and the other view still have to pass.
4. Never treat an artifact left after a failed run as success. The confirmed result requires the successful final summary. A process or power loss during handoff can leave an unconfirmed path. The tests assume a trusted, single-writer private directory and a local Linux filesystem supporting hard links and directory sync. They do not simulate a power failure or a hostile host.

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

Use an unprivileged account with a private local home. Keep release keys, actual archives and endpoints out of this test. A missing program, disabled user namespace, incompatible library layout or absent cache is an incomplete run. Do not use sudo or relax host protections to obtain a pass. Compare a successful exit and the JSON with the `recovery` field in [the new result](page-results.json). The [28 December summary](isolated-results.json) remains available for the earlier revision. Internal challenges are fresh and never printed.

**28 December 2026 UTC.** Two clean runs with fresh comparison questions started at 13:45:39 and 13:47:29 produced identical summaries. All 44 files in the JavaScript manifest have matching Git blob IDs at [the frozen reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/8a90899caae23809bcbf53d13bddfd853a092549) and [the parent of this test](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/7b97e84ddf7164c0b8c6fa113f7ae5de635e254f). The runner checks SHA-256 of the sorted repository paths and LF-normalized contents with a zero byte following each field. The comparison program and fixtures come from the development branch.

## What is tested

1. Generate two invented names and a common reference. Stop A's history read and B's historical proof collection at different points. Resume from distinct files. The local source handles 76 and 73 calls with retries. Both traces cover the same 68 distinct requests. B reuses six complete proof groups. The test checks for either invented spelling, its byte encoding or its hashed name in requests. It never asks for one name at the source. A full-range request can still reveal the range or be correlated by an operator.
2. Wait until the disposable source processes have exited and the sockets are gone. For each return, mount only that copy's eight input paths read-only. Give each program its own process, mount and network namespaces. Probe the visible Linux mounts. The JavaScript reader has its pinned files. The [second implementation](HELD-CHECK.md) has its Go test binary. Neither gets the checkout, fixture generator, source directory, other reader or other holder's files. Only the test driver can see all of them.
3. Check 17 blocks, 24 receipts, three posts and two names. Examine 36, 36, 39, 39 and 39 storage paths at heights 11, 12, 15, 16 and 17. For the selected name, check two changes of holder with positive credit, stake, direct earnings, rewards and pending amounts preserved across each boundary. Check the two original writers, the recipients when the like and reCAW happened and the later holder when the follow happened. The Journal records image references. This check does not recover external image bytes or test browser rendering.
4. Compare the two JavaScript pages byte for byte by digest. Compare answers to a fresh shared question generated after collection. Require another question to produce a different answer. The second program checks the existing comparison commitment from each archive independently. It does not generate either page or answer.
5. Try four damaged sets with each program. Omit height 12, substitute a different outside reference, exchange receipt pins, then exchange the two 36-path sets between heights 11 and 12. Both programs must refuse every case. Construct a separate JavaScript reader without the stylesheet. The account check must still pass and page export must fail with no output. Recheck the other intact set.

## Reopen the fictional page

[Independent review R-04](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8176479049) reproduced all 20 handoff controls and 17 additional predictions on `1121904e`. It found that shell redirection could leave an empty file after failure. A process interrupted after linking a file could leave **all** the expected bytes, too. The old redirected file and an interrupted save both count as unconfirmed.

### For a returning reader

1. Keep the original inputs. Only use this exercise with the **public fictional example**. The main [hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stays in effect.
2. Watch the save finish. Require both exit zero and **SAVED AND REOPENED**. If the command was interrupted, failed or nobody saw it finish, disregard the result. A complete file cannot tell you the exit status of an earlier process. A fresh run in a new empty directory can establish a new result.
3. From a separately checked copy of this revision, open [check-example.html](check-example.html) locally. Choose the fictional `read.html` saved below. 日本語 switches the instructions to draft Japanese. The checker reads bytes locally, never runs the selected file and offers no upload. If the browser cannot check the digest, stop.
4. **Contents match** and **Save of this file unconfirmed** appear together. Use the same run's exit status (0) and exact terminal message, `SAVED AND REOPENED. The fictional Journal matches. No independent recovery claim.` A matching copy alone cannot confirm the save. If either observation is missing, leave that file unopened, keep that run unconfirmed and repeat only the fictional test in a fresh empty directory. A new result cannot certify a past run. Check the displayed 75,900 available, 100 staked, two posts and two transfers. The checker cannot tell whether someone actually ran the exercise, whether the source was trustworthy or who held the records. Do not use a checker and a digest supplied solely by the same untrusted archive.

Expected length is 57,308 bytes. The SHA-256 digest is `c1fa441fa29373e51477f590bd64e13d84ed5e8311e2efae39a9eeb804aee65b`.

### For a developer

Use the full checkout and the same Linux prerequisites as above. The [optional wrapper](save-example.mjs) runs the existing isolated test. It holds the result in memory and checks the child status, diagnostics, size and digest **before** staging a page. It then uses the [existing handoff](deliver-page.mjs) to sync, link without replacement and reopen the file. No change to either reader, the recovery pin or the procedure for people.

```sh
set -eu
umask 077
lab=release/sepolia/replay/block-range/logbook/return-lab
node --test "$lab/deliver-page.test.mjs" "$lab/save-example.test.mjs"
trial=$(mktemp -d)
env -i HOME="$HOME" PATH="$PATH" LANG=C.UTF-8 TMPDIR=/tmp \
  unshare -rn bash -euc 'ip link set lo up
    exec unshare --user --map-user=1000 --map-group=1000 \
      node "$1/save-example.mjs" "$2"' _ "$lab" "$trial"
# Only after the successful save above. Recheck four failure cases using
# the exact good bytes and prove that an existing output is preserved.
node "$lab/save-example.test.mjs" "$trial/read.html"
```

For the optional tests below use locally installed Playwright, a supported browser and a private disposable profile. Set CAW_PLAYWRIGHT to a local package and CAW_BROWSER to a local executable if necessary. Use a non-root user inside the isolated network. Browser protections stay enabled in the launch options, including `chromiumSandbox: true` for Chromium. If a browser requires a different supported user mapping, check the mapping and browser setup on a disposable machine first. Do not disable a sandbox to get a pass. The Linux example below shows the unprivileged mapping used here for Firefox. Chromium on Linux remains unverified in this run.

```sh
engine=firefox
mode=file
export CAW_SCREEN_MODE="$mode"
offline_browser() {
  unshare -rn bash -euc 'ip link set lo up
    exec unshare --user --map-user=1000 --map-group=1000 node "$@"' _ "$@"
}
offline_browser "$lab/read-screen.mjs" "$trial/read.html" "$engine"
offline_browser "$lab/check-screen.mjs" "$trial/read.html" "$engine" "$mode"
if test "$engine" = firefox; then
  offline_browser "$lab/bands.mjs" "$trial/read.html"
fi
```

For an engine unable to load a top-level file, use `engine=webkit`, `mode=route` and `export CAW_SCREEN_MODE=route` before the browser commands. In that mode Playwright supplies the identical bytes for a synthetic loopback URL. It never starts a server. Other requests are blocked except for the reader’s same-origin in-memory JPEG. Keep the process network isolated. This fallback does not verify file opening on that engine.

The [reader test](read-screen.mjs) checks the displayed amounts, both original writers, action charges, recipients at action time and later ownership against the decoded fixture. It starts with two missing images. Bad bytes and a valid JPEG supplied for the wrong post must be refused. The same tiny sample must decode on the matching post in English and Japanese, detach cleanly and disappear on reload. One unique saved reference matches and another does not. An incomplete line stops the batch. A missing match does not establish deletion.

[R-05](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8258417760) found two byte-identical files after different process outcomes. One reader interpreted a content match as a completed save. The updated [checker test](check-screen.mjs) requires the comparison, completion limit and next action to be visible together before scrolling, including at 390 × 664. They share one live status region. The test distinguishes an unreadable file from different contents, checks empty, altered, executable-looking and correct inputs and checks clear, reselection and reload. Only the chosen language fragment (`#ja` or `#en`) survives refresh. No file or result is stored. Screen geometry and markup do not measure comprehension or actual screen-reader speech.

The [Firefox gutter check](bands.mjs) compares boundaries on a full-page capture with those same document coordinates inside ordinary scrolled viewports. No screenshots are retained by that check.

### 31 December 2026 UTC · software checks

See [the rerun](reopen-results.json) for observations and limitations. The [earlier screen report](page-results.json) stays tied to the previous exercise. In our Firefox environment all 11 boundaries showed a color jump in the full capture. Both tested edges of the same rows were continuous in ordinary scrolling. This supports a capture artifact in that environment. It cannot rule out a display defect elsewhere. The illustrated Journal itself is unchanged.

## What still needs another person

The same driver knows the invented source, pins and both stores. Mount isolation cannot witness a real outage, identify a custodian, authenticate the original starting point, or prevent someone with host access from fabricating a run. The exercise does not execute historical transactions, validate live signing, prove controller independence or attest to Sepolia finality.

The open test needs ordinary records and proofs already held by different operators, a reference authenticated independently of the archive and a witnessed return while the original builder and source are unavailable. Retain missing material and dissent as outcomes. Keep routes, roles, times and raw files private. A matching local result never schedules the exercise or clears the release gate.
