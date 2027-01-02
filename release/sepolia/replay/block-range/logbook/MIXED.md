# A full copy and an interval copy in the same recovery

[Try restoring after losing both stations](MIXED-RETURN.md) using either store on its own, without the prior answers or log.

[Input for A](COLUMNS.md) · [Input for B](SOURCES.md) · [Reader](mixed-reader.mjs) · [Offline station](mixed-station.mjs) · [Witness](range-pair.md) · [Readiness](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

**Priority 1 independent recovery is on hold / not yet independently witnessed.** No collection, booking, delivery, restart or cutoff. This is a fictional software test. No participant, sign-up or public report is needed. Leave any existing records alone. The procedure below is for reading and testing, not an invitation to run the held exercise.

Two holders can keep different ordinary records. A keeps blocks and receipts with final storage. B keeps separate runs of blocks with storage proofs at each stop. Both must reconstruct the same accounts, balances and public activity **at the agreed heights**, then recover the selected name. There is no remote name lookup. Use disposable local records only.

A checks the account values at intermediate stops by replaying receipts. B independently checks storage at every stop. Both compare the terminal state. A's earlier values remain inferences. The comparison does not prove signed transaction association, network gas, execution, current Sepolia finality, a physical outage or the independence of either party. It cannot replace the [two-point policy](TWO-PROOFS.md) or [full transaction comparison](ASSOCIATED.md).

## Repeat the controls

In this directory on an isolated Linux test machine with Node 24.20, use a private temporary directory. The tests require no package install, signatures or live provider.

~~~bash
umask 077
unshare -rn node --test --test-concurrency=1 mixed-reader.test.mjs mixed-disk.test.mjs range-pair.test.mjs range-window-core.test.mjs
~~~

The [invented history](INTERVALS.md) has 17 blocks, 24 receipts including a revert, two names, three posts and two funded handoffs. There are five observations at 11, 12, 15, 16 and 17. The first writer, holder at reCAW and holder at recovery differ. The middle holder controlled the name credited 2,000 of the 4,000 test CAW charge. The other 2,000 were for eligible stake. A missing photo must not hide the text. An unverified reply must not acquire a parent by guesswork.

The [reader controls](mixed-reader.test.mjs) cover a different complete branch, a lost receipt, damaged intermediate storage, changed stop list, missing transfer boundary, early request, mismatched commitments and an unfunded selection. The [command test](mixed-disk.test.mjs) is a same-boot practice run. Copying these files to two machines is useful rehearsal only.

## How a hypothetical round would be prepared

1. Use a compatible, separately operated disposable history agreed in advance. The witness chooses the block before and the block of each fully funded writer transfer plus the final height. The trial requires a positive credit, stake, direct earnings, staking rewards and pending income at each qualifying transfer, a post from an earlier block in that ownership period, and one change of holder of that name at the transfer height. No claim about storage inside a block. If the heights cannot be agreed without disclosing a name to the source, stop.
2. Agree on the exact reviewed 40-digit software revision **REV** and **MODE**. Use `mixed-reopened` with separate guest restarts. Use `mixed-practice` for a dry run. Each participant independently obtains the private chain identity, role bindings and 2–8 increasing reference points. The [interval layout](INTERVALS.md) for **POINTS** contains only `parent`, `roles.json` and one `N.round` and `N.ref` for each height in **LEVELS** (comma separated, 5–4096). **LAST** is the separately held terminal reference file. Do not ask either store for the trusted values.
3. Each holder and witness works in their own isolated Linux environment, with persistent local storage and one writer. Use absolute canonical paths, separate 0700 directories and 0600 files. Compare the following digest over independent, authenticated channels before intake. Preserve its origin, participants and observation time separately. A matching file alone is insufficient.

~~~bash
set -euo pipefail
umask 077
unshare -rn node mixed-station.mjs itinerary "$LEVELS" "$POINTS" "$LAST" "$AGREED"
~~~

4. A keeps the [original five files](range.md) in **FOLDER** and their original receipt in **ORIGINAL**. B keeps [five files per disjoint interval](INTERVALS.md) in **FOLDER/N** with the original interval record in **ORIGINAL**. Both keep their own receipt's SHA-256 separately as **RETAINED** (64 lowercase hex digits with a newline). Each uses an empty private **STATION**, side **a** or **b**. Do not share the receipt, spelling, store, boot record or station.

~~~bash
holder() {
  local step="$1"
  shift
  unshare -rn node mixed-station.mjs "$step" "$LEVELS" "$POINTS" "$LAST" \
    "$MODE" "$REV" "$SIDE" "$AGREED" "$FOLDER" "$ORIGINAL" "$RETAINED" "$STATION" "$@"
}
~~~

## Keep the witness outside the two archives

Use the six ordered [witness steps and independently retained pins](range-pair.md#private-procedure-for-a-separate-source). Replace the witness function with the following. **N** is the last height, **ROUND** and **REF** its own two files. **W** is a fresh private directory. **MS** covers the actual clock uncertainty in milliseconds. If using the [five service observations](RANGE-WINDOW.md), keep the independently authenticated **AGREED** as `itinerary.pin` beside the roster pin before starting any listener check. Use the same mode throughout.

~~~bash
witness() {
  local step="$1"
  shift
  unshare -rn node range-session.mjs witness "$step" "$MODE" "$REV" "$W" \
    "$N" "$ROUND" "$REF" "$MS" "$AGREED" "$@"
}
~~~

* Before any cutoff, each runs `holder arrive` and sends only `arrival.json` privately. After the witness retains the arrival record, restart independently and reopen the exact same store. Restore the variables and function. Run `holder restart`. Send **ready.json** for the witness ready step. Do not repeat arrival.
* The witness checks the pre-outage records from both people before recording the cutoff and issuing a new challenge. Never interrupt a public service. The witness must observe what was disconnected, who controlled it and what other routes remained available. Only now agree on the same private test selection, outside the provider. Each participant uses local standard input from a private file with an unrelated filename.
* After hold, only `sealed.json` is needed for the freeze. Before releasing an opening, both holders must be able to confirm the same freeze through a separate trusted path. They do not need to contact one another or disclose identities. A log and a pin packaged with it are insufficient. If any path, agreement or confirmation is missing, stop.

### Before disclosing an opening

The **itinerary** identifies the agreed stops in the history. A **freeze pin** identifies a particular witness record after both holders have sealed their answers. The first cannot tell you which seals were frozen. Each holder needs the ordered log, an independently kept **FREEZE_PIN** for that log and a **SEPARATE_PIN** of the same freeze obtained outside its delivery route. Both holders must be able to authenticate that common reference and the confirmations privately.

**Priority 1 independent recovery remains on hold.** These are separate decisions in a proposed procedure. Do not run the held exercise. A successful local check gives no authority to disclose.

**Seal privately.** In a disposable example, keep the request local. Only the seal would go to the witness.

~~~bash
holder hold "$CHALLENGE_LOG" "$CHALLENGE_PIN" < "$LOCAL_REQUEST"
~~~

Wait for the frozen log and the two independently obtained pin files. Two matching files from one source cannot establish independent control.

**Verify without opening.** Each holder checks their own station. This command writes no opening.

~~~bash
holder check-freeze "$FROZEN_LOG" "$FREEZE_PIN" "$SEPARATE_PIN"
~~~

**STOP. Both holders must independently check and privately confirm the same frozen record before either decides to proceed.** Use the agreed separate, authenticated route without exchanging identities, names or openings. The software cannot tell whether either holder ran this check, confirmed it or received the pins independently. Each holder can decline. Silence, uncertainty, a missing confirmation or a failed check ends the attempt. Keep the original files private. Never switch to the historical `open` command after a stop. It only checks one pin.

<details>
<summary>Separate decision to disclose after mutual confirmation</summary>

Only after both confirmations and your own decision to disclose would you run the following. This command rechecks both supplied pins and **writes an opening** without pausing to ask again.

~~~bash
holder open-checked "$FROZEN_LOG" "$FREEZE_PIN" "$SEPARATE_PIN"
~~~

If it succeeds, only `opening.json` would go privately to the witness. Wait for the comparison and its independently retained pin.

</details>

**Check the comparison separately.** A missing or disputed comparison is incomplete.

~~~bash
holder check "$COMPARE_LOG" "$COMPARE_PIN"
~~~

To check that these copyable steps stay separate, run `node --test mixed-instructions.test.mjs` in this directory. It only reads this guide.

## Keep failures visible

On any refusal preserve the first failure privately and stop. A failed write might leave a partial file. Never send it, replace a pin or take the other holder's copy. On success the local display distinguishes `secondFreezePinChecked` from `openingWritten`. Neither flag proves where a file came from, that anyone else checked, or that a comparison completed. Two files copied from the same source can still match. Do not publish either digest.

The witness command prints a generic failure. If it reached the private note stage, the note records an attempt number, a link to the preceding record and an outcome. It distinguishes unavailable or invalid submissions from two valid but different results. It does **not** name a party or retain an answer or a differing category. The internal comparison can distinguish book, account and activity after validation. These groups overlap and the command does not expose them. A witness with only the note cannot tell which group differed, why it differed, which answer was correct or who was responsible. Do not ask anyone to publish an opening to answer these questions.

A matching note is insufficient. Preserve the final comparison pin through a separate trusted route. With only the freeze pin and both formal completion files missing, a later read can report zero completions for either an unfinished comparison or a lost record. Treat completion as unknown. See [the limits of witness review](range-pair.md).

No report is required. If a fictional check needs discussion, give only the public revision, aggregate outcome and first failing step. Keep prompts, contact details, timestamps, routes, names, addresses, private logs, file digests, raw posts, challenges and openings private. Record unknowns as **INCOMPLETE** and unattempted checks as **NOT RUN**. No two matching files or reports can authorize a release.
