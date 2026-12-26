# Compare two offline recoveries without sharing the selected account

[Compare a full archive with several disjoint intervals](MIXED.md). Each holder can reopen their original responses and check both sides of a funded name transfer. Keep the reference list outside the archives.

[Lost the reader machine?](REPLACEMENT.md) An optional private check can rebuild both recorded results from the original responses and small separately held values. The ordinary solo reader remains available without a witness.

**Before either holder arrives**, an observer with direct sight of the trial listeners can [bind the cutoff to five observations in the same network workspace](RANGE-WINDOW.md). Use its closed reading as the private cutoff digest. Keep the manual procedure and all human checks if those conditions are unavailable, and record the listener test as NOT RUN.

**If you hold both storage points**, use [the six-file procedure](TWO-PROOFS.md) with the trial reference and a new round. Keep the matching holder function and mode throughout. The five-file example below retains only terminal storage.

[Also check who paid network fees](ASSOCIATED.md) when both holders have retained full signed blocks. All roles must agree on a linked comparison before starting. These additional files cannot be inferred from receipt hashes.

**Who can use this?** A holder with the [five-file range archive](range.md), a second holder who acquired the same history separately and an outside observer with an independently authenticated reference. No signing, keys, browser, paid service or access to a shared database. Do not share this rehearsal's private files here.

This is an additional check on terminal storage and replayed receipts. The earlier [six-file witness](custody-witness.md) keeps its own intake format. Its records and arrivals are not interchangeable with a new round. Neither format establishes control of a machine or proves an outage by itself.

## What I ran on 25 and 26 December 2026 UTC

I used one machine. A read receipts by block and B looked them up individually, on separate loopback listeners with separate directories. A third process read only headers and four terminal program proofs. The JavaScript and Go reference readers agreed. They saw the same synthetic source. Each isolated reader first restored every account and then, in a second process, a single spelling provided locally after the test sources exited. No network request used that spelling.

| Input | Blocks | Receipts | A / B receipt requests | Matching sealed answers |
| --- | ---: | ---: | ---: | ---: |
| [Example](range-two-example.json) | 12 | 17 | 11 / 17 | 2 |
| [First reconstructed control](range-two-derived.json) | 170 | 29 | 29 / 29 | 2 |
| Second reconstructed control | 170 | 29 | 29 / 29 | 2 |

One early repeat of the larger practice stopped before producing a report. The cause remains unknown. I kept that failure separate and moved each recorder to a new process with an empty environment. The final command now identifies the last practice step on failure. I ran the final version three times on each input. The per-input aggregate files matched byte for byte. Each run stopped an attempt to open A's result before B had sealed an answer, a changed backup receipt at B, swapped answers and a same-boot restart in the reboot-required mode. The comparison includes the whole book, the same selected account, activity, its original writer and a funded transfer with positive credit, stake, direct earnings, staking rewards and pending income. These last three are checks on the record, not extra amounts to add to the balance. A single comparison result never qualifies as proof of independent custody. Neither a real reboot nor an independently observed cutoff was tested here.

## Repeat the test

For the six offline comparison tests, use Node 24 in this directory. For the rest follow [the Linux setup](range.md#reproduce-the-public-exercise), including the local **tools** directory and **isolated** shell function. Do not replace missing bubblewrap with an unrestricted launch.

~~~bash
unshare -rn node --test range-pair.test.mjs
isolated range-drill.mjs example "$tools/ordinary" "$tools/outside" | cmp - range-two-example.json
# Only for an operator with both sets of reconstructed practice records
# isolated range-drill.mjs derived "$tools/ordinary" "$tools/outside" "$DERIVED" | cmp - range-two-derived.json
~~~

## Private procedure for a separate source

Use only an agreed, disposable, compatible local trial. Keep each station private and single-writer. In every role, first review the exact same 40-digit **REV**, independently choose the chain and four program identities, and agree the terminal height **N**. Refuse a checkout, pin or witness selected solely by the archive. No scripts supplied by the source should run on the holder machines.

1. Follow [the range procedure](range.md#agree-the-inputs-before-the-outage). The witness calculates **REF** from their own source. A and B obtain the round and reference through independent authenticated channels and check them against their own ordinary responses. Before the cutoff, each holder privately retains **RECEIPT** and its digest away from the archive. Check the digest manually against that separate record on restart and before recovery. Never put a name, raw address, seed phrase or signing information in a command or report.
2. For the real reboot check set **MODE=reopened** everywhere. Use **practice** for a same-boot dry run. The mode forms part of the agreement. Use permanent local storage across the reboot. Use canonical absolute paths with 0700 directories and 0600 private files. For each holder create an empty directory **STATION**, assign **SIDE=a** or **SIDE=b** and run the following setup again after reboot.

~~~bash
set -euo pipefail
umask 077
holder() {
  local step="$1"
  shift
  unshare -rn node range-session.mjs holder "$step" "$MODE" "$REV" "$SIDE" "$STATION" \
    "$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$ARCHIVE" "$RECEIPT" "$@"
}
holder arrive
# Send arrival.json privately to the witness. Wait for their ordered record.
# Only after the witness confirms both arrivals, restart the guest yourself.
# Restore the variables and function. Do not repeat the arrive command.
holder restart
# Send check-in.json privately. Do not send the station, archive or receipt.
~~~

3. The witness uses an empty directory **W** and a conservative clock error **MS** in milliseconds. Require a reliable clock and strictly separated uncertainty intervals. Use a pre-existing private authenticated channel to verify who sent each packet. Keep an outside copy of each new log fingerprint before proceeding. For every following step, **PIN** below denotes that earlier pin file obtained separately from the log. A copied log plus its accompanying pin alone does not protect against rollback.

~~~bash
witness() {
  local step="$1"
  shift
  unshare -rn node range-session.mjs witness "$step" "$MODE" "$REV" "$W" \
    "$N" "$ROUND" "$REF" "$MS" "$@"
}
witness arrive "$ARRIVAL_A" "$ARRIVAL_B"
# Retain arrive.pin separately. Wait for both holders to restart.
witness ready "$W/arrive.json" "$ARRIVE_PIN" "$READY_A" "$READY_B"
# Only after observing the cutoff record its own independently kept digest.
witness outage "$W/ready.json" "$READY_PIN" "$STOP_DIGEST"
# After the uncertainty margin, issue a fresh unpredictable comparison.
witness challenge "$W/outage.json" "$OUTAGE_PIN"
~~~

The witness must separately establish who controls the trial source and both holders, which dependencies are shared and when the builder, live source and fallback paths were unavailable to each person. **STOP_DIGEST** contains the SHA-256 of that private observation (64 lowercase hex digits). The command records a commitment, not the underlying facts. Do not turn off public services. No witness or observer should take an outage action without the trial operators' agreement.

4. Only after the cutoff, privately select the same previously undisclosed test name for both holders. Each holder receives the ordered challenge log and a separately authenticated challenge pin. Put the spelling only into a protected local file (1–64 lowercase ASCII letters or digits) and use standard input. Keep any filename unrelated to its contents. The isolated program verifies the whole book before it reads the spelling.

~~~bash
holder hold "$CHALLENGE_LOG" "$CHALLENGE_PIN" < "$LOCAL_REQUEST"
# Each participant sends only sealed.json privately to the witness.
witness freeze "$W/challenge.json" "$CHALLENGE_PIN" "$SEALED_A" "$SEALED_B"
# Each participant checks the independently held freeze pin and their own seal.
holder open "$FROZEN_LOG" "$FREEZE_PIN"
# Each sends only opening.json to the witness, using the original channel.
witness compare "$W/freeze.json" "$FREEZE_PIN" "$OPENING_A" "$OPENING_B"
~~~

The commands above alternate between the witness machine and the two holders. Never put the other holder's data on a recovery machine. New files cannot replace earlier records. If a process stops midway, preserve the partial evidence privately. Do not reissue a challenge into that round or combine evidence from separate rounds. Repeat from fresh inputs and swap the receipt collection routes.

**Acceptance limits.** This exercise requires no new transaction or signature. The comparison does not validate raw transaction bodies, prove physical separation, authenticate the clock, exclude collusion or rule out a second copy fetched before isolation. The isolated comparison supports a maximum of 1 MiB per decoded result and 100,000 JSON items. Larger results stop. Reports contain no raw account data, but even a digest with a challenge can help someone guess a private selection. Keep all logs, commitments, openings, revisions of private data and name files private. Report only the public software revision, mode, aggregate counts, uncertainty, dependencies, independent observations, omitted checks and first failure.
