# Assemble a history from sources that retained different blocks

A holder can now start with the first archive, leave its service behind, and collect a later interval from a second service which cannot answer any of the earlier requests. A third can replace the second midway through an interval. After each successful read the holder installs **just the new interval** offline. No one service has to supply the complete history.

[Collector](interval-intake.mjs) · [Which requests leave the holder](interval-route.mjs) · [Tests](interval-intake.test.mjs) · [Recover after a cutoff](INTERVALS.md) · [Volunteer](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

This is a way to collect material for **a new local exercise**. Leave both volunteers' practice copies and the original [six-file round](TWO-PROOFS.md) unchanged. A successful run with the supplied example cannot establish independent custody of the original funded trials, an actual outage, signature validity or public finality.

If earlier storage is unavailable or the proof source has no receipts, consider [the separate terminal-only exercise](COLUMNS.md) before choosing a policy.

## What must already exist

1. Agree the revision, local chain origin, four program identities, height boundaries, allowed age, uncertainty and stop conditions with the observers and independent holders. A range of 2 to 8 increasing end heights from 5 to 4096 is supported. If planning to check a transfer, retain the heights on both sides of it for the whole trial. Do not tell the providers which name you might choose.
2. For **each** boundary, an observer independent of archive delivery obtains its ancestry and four program proofs, chooses a fresh round and sends each holder the [reference](range.md#agree-the-inputs-before-the-outage) over a separately authenticated path. Keep the most recent reference independently too. A hash in the same package as the responses is insufficient. Record who controlled the observer, stores, clocks and fallbacks. If those facts cannot be established, keep the result as practice.
3. Each source needs the local chain ID, hash-only numbered blocks and receipts for **its interval only**, including its end block. It must serve four program account proofs at that height and hash-bound canonical storage proofs covering **every** account and post required by the reader. A holder can use their own local offline service over IPv4 loopback. Never expose it to the Internet. A service without the storage data required at that boundary cannot supply a complete interval.
4. On each machine separately use a trusted Linux account and private physical paths. Keep the input directories, latest digest, new recovery directory and private scratch area separate. Use one writer, mode 0700 directories and 0600 files. Put the two output directories on the same filesystem. A partial download and temporary complete prefixes stay in scratch. Plan for several times the size of the final archive and preserve failed attempts privately.

### Collect before cutoff

Use Node 24.20 from this directory. No wallet, signing, payments or new deployment. The following variable names are local. Use a fresh ROOT, the observer's POINTS directory and the latest reference file LAST prepared as in [ordinary responses](INTERVALS.md#use-ordinary-responses-from-other-sources). Do not copy the example pins into a trial.

~~~bash
set -euo pipefail
umask 077
mkdir -m 700 "$ROOT/raw" "$ROOT/scratch"
args=("$CUTS" "$POINTS" "$LAST" "$ROOT/raw" "$ROOT/scratch")

# N is the next end height in CUTS. For 11,12,15,16,17 the first N is 11.
node interval-intake.mjs start block "${args[@]}" "$N" "$LOCAL_PORT"
unshare -rn node interval-intake.mjs install offline "${args[@]}" "$N"
~~~

Repeat those two commands once per stop in the agreed order. Each LOCAL_PORT is the port for that stage on the holder's machine. Use `single` instead of `block` for a service limited to per-transaction receipts. Only the current source's checked block supplies those lookup labels. The route has no account input. Providers can still see which block range and program storage paths they serve. The reader makes no privacy claim about traffic patterns, the operating system or a compromised station.

- **If interrupted during collection**, keep every file. If the active height already has its private capture marker but no complete ordinary directory, run `node interval-intake.mjs resume block "${args[@]}" "$N" "$REPLACEMENT_PORT"`. The replacement can use the other receipt method. It must lead to the same independently held end point. If the marker was never written, inspect the failure, preserve the incomplete attempt and prepare a separate work area for a new run.
- **If collection completed**, the network is no longer needed to install that interval. The isolated installer checks the complete prefix against the outside reference, trims away earlier heights and verifies the same recovered result under the original set of points. It syncs five files, verifies them, checks the unchanged inputs and renames one directory. The reader never reads the scratch area. If installation was interrupted before rename, run the same offline install again. If the complete height already exists, preserve it. The next step rechecks it and refuses to overwrite.
- **If the source disagrees**, record the first differing height or proof, role, times and dependency privately. A changed service can offer a complete alternative history. A matching internal chain does not override the outside pins. Do not replace them, drop a boundary or switch to the best-looking outcome.
- **After the last stop**, use [the offline holder procedure](INTERVALS.md#use-ordinary-responses-from-other-sources) to seal the original receipt and give its digest separate custody **before** any witnessed outage. Check both originals after restart. Only after the cutoff may the witness choose a name privately. Neither holder should see the other answer until both are recorded. An incomplete attempt must never fall back to the nearest balance. Keep the record of dependencies and dissent even if the views agree.

## Public control

These tests create their own files. They require no RPC account, name, public endpoint or Go installation. The first pair runs with networking off. The second command needs **only** loopback inside its own network namespace. The stop test terminates a disposable Node child before and after rename. It does not simulate power loss or establish a disk controller's durability.

~~~bash
unshare -rn node --test --test-concurrency=1 interval-route.test.mjs interval-install.test.mjs
unshare -rn bash -ec 'ip link set lo up && exec node --test --test-concurrency=1 interval-intake.test.mjs'
~~~

### 26 December evidence

[WD-27 independently ran the earlier logbook suite at f25f6f3d](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8086128530), including the offline disjoint-interval and row-repair tests. **218/218 passed** once with Node 24.20.0 on an isolated loopback. This predates the new collector. Preserve [the first listener failure on an earlier revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8085423013) and its later passes. The cause remains unresolved. That reviewer did not run Go or browser tests.

New work used an **in-memory JavaScript adapter**, one operator and generated records. The sources were simulated. Each served exactly one band. The first listener for each band failed on the first nonempty storage request. All ten replacement attempts resumed without repeating a receipt request. Neither selected spelling appeared in the requests. Earlier queries stayed on disk. The original writer, recipient at reCAW and new holder remained distinct as in [the original control](INTERVALS.md).

| End height | New blocks | Receipts through height | Checked storage positions | Block-mode requests | Single-mode requests |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 11 | 1–11 | 17 | 36 | 40 | 57 |
| 12 | 12 | 18 | 36 | 21 | 22 |
| 15 | 13–15 | 22 | 39 | 25 | 29 |
| 16 | 16 | 23 | 39 | 21 | 22 |
| 17 | 17 | 24 | 39 | 21 | 22 |

The two paths reproduced the same two accounts, three posts, two transfers and full book. The five stops cover 17 blocks and 24 receipts. Only the reader took a local name. Both reconstructions returned the original public Mist page digest. The route controls included 43 synchronous and five asynchronous refusal assertions. Each collection method ran 42 negative cases with simulated storage and transport. Interrupting the simulated rename on either side left an empty reader directory or one complete height. Both cold readers recovered all 17 receipts at the first stop with zero requests.

**Open** — actual terminal sessions with the new code, process stops and filesystem durability, externally operated sources, independent pre-outage custody and reference, physical restarts and a witnessed cutoff. The JavaScript tests cannot establish these facts. Please report the exact revision, platform, methods, height bands, receipt and slot totals, role relationships, clock limits, interruptions, first disagreement, skips and omissions. Keep raw responses, account details, request values and fingerprints private.
