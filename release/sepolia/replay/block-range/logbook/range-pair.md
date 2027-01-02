# Compare two offline recoveries without sharing the selected account

**Priority 1 independent recovery remains on hold / not yet independently witnessed · 2 January 2027 UTC.** No collection, booking, delivery, restart or cutoff. No real name, participant, appointment or report needed. Leave retained files and the [frozen procedure](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) alone. For one private software check, use [the smaller fictional lesson](return-lab/ONE-NAME.md).

## Checking the readers together

This draft compares [the separate witness changes](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/986a1a6790c0fe7fd95869aa58ef28d601d9624a) with [the history reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/05a6e4114f2a8b6fdf185510de2722a2534ecab0) on one machine. Both had changed `range-pair.mjs` and `range-session.mjs`. Taking either file unchanged would discard checks.

- A missing opening can mean a wrong path. A malformed opening is a separate outcome. A substantive difference requires **both** openings to match the earlier commitments. Never infer who withheld something or which answer is right.
- The command keeps failure text generic. Only the caller inside the private reader can learn which of book, account and activity disagree, after both openings validate. The local record still distinguishes missing, invalid, differing and matching submissions. It never contains either answer or the categories that differed.
- A full holder uses seven archive arguments and a linked holder uses ten. A separate freeze pin follows the stage log and its pin in either layout. The reader checks it again before releasing an opening. A changed pin stops the checked path. Two filenames cannot prove two operators.
- A [mixed holder](MIXED.md#before-disclosing-an-opening) checks the agreed heights **and** the independently retained freeze. These identify different things. The mixed witness binds the same itinerary when reopening. A notes-only review never counts as the completed return. A matching note cannot replace the final log, its separately retained pin or a witness.

| Holder command | Original or linked history | Mixed stores |
| --- | --- | --- |
| `check-freeze` | Reads a separate pin without writing the opening | Same check on top of the itinerary |
| `open-checked` | Rechecks both pins before writing | Rechecks both pins and the itinerary before writing |
| `open` | Older one-pin control | Older one-pin control with itinerary |

Use `range-session.mjs holder` for original and linked stores. Use `mixed-station.mjs` for mixed stores. A separate **file** alone cannot prove separate custody. A prior check never substitutes for rechecking at release. Never use the older control as a fallback. The flags on the mixed holder are local diagnostics only. None of these commands authenticates a clock, a starting checkpoint or another operator.

A safe rehearsal also needs prior agreement on the complete records, separate control, route, clock uncertainty, timing, witness and stop conditions. If any are uncertain, stay stopped. No failed step may be retried using a weaker mode. The historical commands below document earlier trials. They do not authorize the held exercise.

### Local checks on this draft

**2 January 2027 · Mixed holder revision. Priority 1 independent recovery remains on hold.** On one isolated Linux machine the two commands below passed **51/51** and **19/19** with zero skips. The extra case keeps the historical control separate from the checked path. Both fictional stores stopped on missing, aliased, wrong or changed second pins. The precheck left the station contents unchanged. Changing the retained file after a good precheck prevented the opening. Fresh disposable controls completed the two replacement reads. All inputs and channels were under one operator. This says nothing about actual independence. Earlier results and the first reported failure remain below.

Use a full clean copy of this tree. Run from this directory on Linux with the [reviewed dependencies and isolated shell](range.md#reproduce-the-public-exercise), Node 24, Python 3, bubblewrap and `ip` from iproute2 on PATH. None of these commands calls for an external participant. Do not use any real records.

The second group needs a local listener. A new network namespace starts with loopback down. Enable **only** loopback inside that new namespace. If isolation or this initialization fails, stop and keep the first result. Never rerun on an externally connected network. The [independent review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/139#issuecomment-8301866512) at `6fb0d680e3` observed **17/18** with the earlier command and a separate successful diagnostic with loopback up. The earlier 18/18 local observation below used loopback. It cannot replace the reviewer's result.

~~~sh
unshare -rn node --test --test-concurrency=1 range-pair.test.mjs range-progress.test.mjs \
  range-reader.test.mjs mixed-reader.test.mjs range-diagnose.test.mjs return-lab/one-name.test.mjs
unshare -rn sh -ec '
  ip link set dev lo up
  exec node --test --test-concurrency=1 replacement-core.test.mjs associated-reader.test.mjs \
    reading-gaps.test.mjs reading-model.test.mjs mixed-disk.test.mjs transfer-station.test.mjs
'
# After preparing both local Go tools as described in range.md
set -o pipefail
isolated range-drill.mjs example "$tools/ordinary" "$tools/outside" | cmp - range-two-example.json
isolated replacement-drill.mjs "$tools/ordinary" "$tools/outside"
~~~

**Earlier integration at `6fb0d680e3`.** An initial partial export loaded only 38 passing cases and two failed suites. The full clean export passed **51/51** and **18/18** on Node 24.20.0. Go 1.27.5 outside-reader tests passed. The 12-block trial with 17 receipts matched the existing JSON exactly. The [replacement trial](REPLACEMENT.md) restored identical Journal HTML twice using different local response directories, three matching comparison values and no prior station inputs in the restore directory. Four controls stopped before a Journal was written. They used a changed receipt reference, a duplicated or altered comparison value and a different name.

One operator controlled the original data, two directories, comparison values and clock. There was no real reboot, authenticated outside observation, external holder or witnessed outage. The linked holder and mixed witness cases use constructed inputs for argument and validation checks. No new linked transaction history or signatures were produced. A passed local check never lifts the hold.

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

## What changed after the [independent review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/112#issuecomment-8250478066)

The reviewer reproduced the six comparison tests and the 12-block output at `1c7127dc20a0feb33418101b8d38696131e5eca9`. They demonstrated an ambiguity with constructed inputs. Previously, the last witness record for a missing opening and for two different valid openings was the same freeze. Their independent check was of the software on fictional data.

**This is draft software for local rehearsal.** [The hold in #103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stands. No new procedure, contact, timing or collection is being requested. Do not send these files to the builder or to a public thread.

### What the witness can now tell apart

After checking both the outside freeze pin and the witness's retained freeze, `witness compare` adds a new 0600 file inside the private witness directory. Read `comparison-0001.json` and subsequent numbered notes only there. Console output remains generic on failure. Existing archives, packets, published aggregates and the six-stage log format are unchanged.

| Private outcome | What it establishes |
| --- | --- |
| `opening-unavailable` | At least one file was absent at the supplied path. A typo in the filename can give this result even after delivery. No conclusion about a person's actions. |
| `invalid-opening` | At least one supplied file or the pair failed the checks. An incorrect path or permission can also cause this. |
| `unavailable-and-invalid` | One file was absent and the other could not be validated. |
| `different-results` | Both openings matched the frozen commitments, but the results differed. Stop. The note cannot say who was correct. |
| `matching-openings` | Both matched and agreed. This alone does not mean the comparison finished. Require the ordinary completed comparison log, its separately retained pin and the usual checks. |

Each note contains only its sequence number, a digest linking to the previous note or freeze, and its outcome. No spelling, role, raw answer, opening, timestamp, account field, boot identifier, network information or error message is copied into it. Never publish these notes, their hashes, identifiers or filesystem metadata. They can still be linked to the same private session.

The command uses exclusive creation with a single local writer. It checks the chain before adding a note and stops on a gap, a broken link, a damaged file, an existing final comparison or the 256-note cap. A damaged or incomplete write is a stop, never an invitation to erase a record. These files are append-only **through the tool**. They cannot exclude a dishonest local custodian rewriting the tail, fabricating input, deleting a directory or showing different records to different people. Keep independent evidence if that distinction matters. A missing opening can arrive later under the same freeze. Never replace an earlier answer or change the challenge to obtain a match.

### Reproduction on 31 December

With external networking disabled, Node 24.20.0 and bubblewrap 0.6.1, 18 tests passed across the pair, private-note and range-reader files. The Go outside-reader tests passed. Three complete synthetic runs used an isolated loopback network. Each matched the original published [aggregate](range-two-example.json) byte for byte (SHA-256 `60159b88853adf37dadbdd385242553d55e5659516522f2463399be963287e90`). The extended drill also tried different freeze pins before either release, then an absent and a malformed opening before a valid comparison. The deliberate two-answer disagreement is a separate constructed test. One environment supplied every role. Neither actual custody, a real reboot, absence of the builder nor external checkpoint authentication follows.

### Returning to the records after [R-02](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/112#issuecomment-8254307184)

At `7c09dbaf` the reviewer independently reproduced 18 focused checks and the fictional aggregate. In their additional controls 16 attempts recorded matching openings. Only 11 completed. The five other notes remain observations. Neither a file at the wrong path nor an absent file can establish whether someone responded. A second review by the same testing operator is still software evidence only.

A returning witness can now re-read the records **without writing, asking either holder to reopen, or disclosing a name**. Use only on a quiet, isolated copy of the draft example. Stop all writers first. The `witness` function below supplies the original context and the existing clock-bound argument. This command makes no new time observation. Keep the retained pins in private directories outside the witness directory, obtained independently of the copy under review.

**Start with what you remember retaining separately.** The contents of the working folder alone cannot tell you whether a comparison ever finished. [R-03](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/112#issuecomment-8255906199) demonstrated this by setting aside both final files on a fictional copy.

| What you have | What to conclude |
| --- | --- |
| A previously retained comparison pin or independent reason to expect a completed record | Require both outside pins and both local final files. If any are missing, record **unresolved missing evidence** privately. Stop. A notes-only result cannot substitute for the missing comparison. |
| Just one local final file | The pair is incomplete. Preserve it and stop. |
| Neither local final file and no evidence of earlier completion | You can check the retained notes alone. Completion is unknown. If unsure whether a pin ever existed, keep that question open. |

~~~bash
# When checking a completed comparison, always supply both outside pins.
witness review "$RETAINED_FREEZE_PIN" "$RETAINED_COMPARE_PIN"

# Only to inspect notes when no completed record is expected.
witness review "$RETAINED_FREEZE_PIN"
~~~

* `review-notes` indicates the freeze and note sequence were read. It always reports zero completed matches, even if the last note records matching answers.
* `review-log` requires both outside pins, both local final files, the same frozen prefix and a full replay of the six recorded stages, including both openings. This rechecks the witness record. It does not run the archive readers or authenticate the pins.
* A partial pair, absent required pin, damaged chain or change between reads stops the check. Missing evidence stays missing. Never recreate a retained pin from the files it is supposed to check.
* During comparison or review, a generic **PRIVATE REVIEW** warning means to preserve the evidence and examine the notes locally. It appears for incompatible match and disagreement observations under one freeze, a completed log missing its expected last matching note, or the last eight slots of the 256-note limit. It prints no reason, outcome, role, filename or digest. A local warning cannot overturn a valid comparison or decide which record to trust. Resolve any inconsistency independently before relying on it. A consistent-looking replacement history can still go undetected.
* The warning starts at note 249. Note 256 can finish a valid comparison. If it records an unavailable opening instead, a later attempt cannot complete the round. Avoid polling with `compare`. Review is read-only. Do not delete, rename or restart a record to force success.

**Read the notes privately.** The same generic `review-notes` output can follow unavailable openings, different answers or matching answers. It cannot show that everyone agreed. An `INCOMPLETE` result may stop before a warning can appear. Silence establishes nothing about consistency. The review covers the freeze, numbered notes, supplied pins and any required final comparison. Other files and intermediate work in the directory are outside that conclusion. Keep all files, hashes, roles and paths private.

**What stays unknown.** A completed log alone cannot show whether *either* holder ran the optional checks, whether both checked the same reference or where either copy came from. Checking two consistent copies supplied by one source cannot resolve conflicting views across holders. No new receipts, identities, contact or participation are requested.

The additional focused controls invoke both holder commands on disposable stations, change a pin after a successful check, preserve the earlier fictional path, distinguish a failed comparison with a matching note, simulate conflicting histories in both directions and cover exhaustion and read-only review. The synthetic holders and all pins share one operator. At this revision **27 of 27** focused tests and the Go outside-reader checks passed. Each of three new runs matched the published 12-block, 17-receipt aggregate byte for byte. These checks do not establish an independently witnessed return.

### R-03 follow-up · 31 December 2026 UTC

The independent reviewer reproduced all 27 checks at `c15c3438` and reported 169 additional synthetic command operations. Their second execution used the same operator. They did not repeat participant-side recovery. The [full account](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/112#issuecomment-8255906199) covers the missing-pair ambiguity and what the warnings do and do not reveal.

Four new [regression checks](range-progress.test.mjs) exercise the unchanged witness commands on disposable records. They set aside and restore both final files, show a refusal that occurs before a warning, compare intentionally indistinguishable terminal output for three different histories, and complete a valid comparison on note 256. The review test compares file bytes, device and inode, mode, link count, size and modification and change times before and after. It excludes access times, which a read may change.

Locally all **31** focused checks passed twice on Node 24.20.0 with external networking disabled. The Go outside-reader tests passed and one 12-block fictional run reproduced [the same aggregate](range-two-example.json) byte for byte. Its SHA-256 was `60159b88853adf37dadbdd385242553d55e5659516522f2463399be963287e90`. The 179 other exercise inputs matched `c15c3438`. This change is confined to the guide and tests. [The hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) continues. There is no new schedule, participation request, independently witnessed outage or custody result.

## Repeat the test

For the offline tests, use Node 24 in this directory. For the rest follow [the Linux setup](range.md#reproduce-the-public-exercise), including the local **tools** directory and **isolated** shell function. Do not replace missing bubblewrap with an unrestricted launch.

~~~bash
unshare -rn node --test --test-concurrency=1 range-pair.test.mjs range-progress.test.mjs range-reader.test.mjs
isolated range-drill.mjs example "$tools/ordinary" "$tools/outside" | cmp - range-two-example.json
# Only for an operator with both sets of reconstructed practice records
# isolated range-drill.mjs derived "$tools/ordinary" "$tools/outside" "$DERIVED" | cmp - range-two-derived.json
~~~

## Private procedure for a separate source

**Reference only. Priority 1 independent recovery remains on hold. Do not start or collect.**

**Before volunteering.** The holder steps can run in sequence. The software checks order with clock error and sets no general upper response deadline. Starting at check-in, each holder must stay on the same boot through commitment and opening. A second reboot, losing state or being unable to keep that environment private means stop. No one needs to stay online or disclose a schedule. Do not weaken isolation to keep the machine available.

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
# Optional local typo check before hold creates any new output.
# Independently enter the spelling a second time in a different protected file.
# Do not put either spelling in a filename, shell argument or terminal history.
test ! "$LOCAL_REQUEST" -ef "$LOCAL_CONFIRMATION" || exit 1
cmp -s -- "$LOCAL_REQUEST" "$LOCAL_CONFIRMATION" || exit 1
holder hold "$CHALLENGE_LOG" "$CHALLENGE_PIN" < "$LOCAL_REQUEST"
# Each participant sends only sealed.json privately to the witness.
witness freeze "$W/challenge.json" "$CHALLENGE_PIN" "$SEALED_A" "$SEALED_B"
# Each holder first checks the same separate reference without releasing a file.
holder check-freeze "$FROZEN_LOG" "$FREEZE_PIN" "$SEPARATE_PIN"
# Wait until the two independent checks against one common record are confirmed.
# Each rechecks the pins at release. Never switch to a weaker path on failure.
holder open-checked "$FROZEN_LOG" "$FREEZE_PIN" "$SEPARATE_PIN"
# Each sends only opening.json to the witness, using the original channel.
witness compare "$W/freeze.json" "$FREEZE_PIN" "$OPENING_A" "$OPENING_B"
~~~

The optional spelling comparison is a local byte check before invoking the reader. It assumes two different, protected, ordinary files with the same line ending. **Check the actual spelling before proceeding.** Two identical typos still match. An incorrect selection can consume the one attempt for this round even when the intended selection would have worked. No dictionary, provider or third party sees the spelling. The recovery reader itself still finishes the full replay before reading the request. Preserve partial records on failure.

**Two paths to one freeze.** The first pin must already be retained independently of the supplied log. The separate pin must come from a common record outside that delivery route which both holders can authenticate independently. Neither holder needs the other's identity, records or contact details. Use an already trusted private path. Stop if the common record, both confirmations, its custody or its independence cannot be established. Different paths on disk are necessary here but two copies from one source can still pass. The software cannot authenticate a route or prove anyone else checked. A colluding witness and holder remain a risk. The older `open` command is retained for older fictional controls and does not require a second pin. Never treat it as an equivalent check.

The commands above alternate between the witness machine and the two holders. Never put the other holder's data on a recovery machine. New files cannot replace earlier records. If a process stops midway, preserve the partial evidence privately. Do not reissue a challenge into that round or combine evidence from separate rounds. Repeat from fresh inputs and swap the receipt collection routes.

**Acceptance limits.** This exercise requires no new transaction or signature. The comparison does not validate raw transaction bodies, prove physical separation, authenticate the clock, exclude collusion or rule out a second copy fetched before isolation. The isolated comparison supports a maximum of 1 MiB per decoded result and 100,000 JSON items. Larger results stop. Reports contain no raw account data, but even a digest with a challenge can help someone guess a private selection. Keep all logs, commitments, openings, revisions of private data and name files private. Report only the public software revision, mode, aggregate counts, uncertainty, dependencies, independent observations, omitted checks and first failure.
