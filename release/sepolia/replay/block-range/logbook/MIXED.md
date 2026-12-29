# A full copy and an interval copy in the same recovery

[Try restoring after losing both stations](MIXED-RETURN.md) using either store on its own, without the prior answers or log.

[Input for A](COLUMNS.md) · [Input for B](SOURCES.md) · [Reader](mixed-reader.mjs) · [Offline station](mixed-station.mjs) · [Witness](range-pair.md) · [Readiness](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

**Additional private exercise. External run open.** Two holders may have different answers to “what did you keep before the outage?” A kept all the blocks and receipts with final storage. B has separate runs of blocks with storage proofs at each stop. Neither has to copy the other's archive. Both must reconstruct the same accounts, balances and public activity **at the agreed heights**, then recover the selected name. There is no remote name lookup. Use disposable local records only.

A checks the account values at intermediate stops by replaying receipts. B independently checks storage at every stop. Both compare the terminal state. A's earlier values remain inferences. The comparison does not prove signed transaction association, network gas, execution, current Sepolia finality, a physical outage or the independence of either party. It cannot replace the [two-point policy](TWO-PROOFS.md) or [full transaction comparison](ASSOCIATED.md).

## Repeat the controls

In this directory on an isolated Linux test machine with Node 24.20, use a private temporary directory. The tests require no package install, signatures or live provider.

~~~bash
umask 077
unshare -rn node --test --test-concurrency=1 mixed-reader.test.mjs mixed-disk.test.mjs range-pair.test.mjs range-window-core.test.mjs
~~~

The [invented history](INTERVALS.md) has 17 blocks, 24 receipts including a revert, two names, three posts and two funded handoffs. There are five observations at 11, 12, 15, 16 and 17. The first writer, holder at reCAW and holder at recovery differ. The middle holder controlled the name credited 2,000 of the 4,000 test CAW charge. The other 2,000 were for eligible stake. A missing photo must not hide the text. An unverified reply must not acquire a parent by guesswork.

The [reader controls](mixed-reader.test.mjs) cover a different complete branch, a lost receipt, damaged intermediate storage, changed stop list, missing transfer boundary, early request, mismatched commitments and an unfunded selection. The [command test](mixed-disk.test.mjs) is a same-boot practice run. Copying these files to two machines is useful rehearsal only.

## Prepare a new round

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
* Alternate the holder commands below with the witness steps. After hold, send only `sealed.json`. After **both** seals have been frozen, open and send only `opening.json`. After the witness compares, both holders check the final log against the separate comparison pin. Each log is the full private log up to that stage. Recheck the ordinary responses and pins at every step.

~~~bash
holder hold "$CHALLENGE_LOG" "$CHALLENGE_PIN" < "$LOCAL_REQUEST"
# Wait for freeze.
holder open "$FROZEN_LOG" "$FREEZE_PIN"
# Wait for compare.
holder check "$COMPARE_LOG" "$COMPARE_PIN"
~~~

## Keep failures visible

On any refusal preserve the first failure and stop. Never fix a mismatch by taking the other holder's copy or replacing a pin. If two valid openings differ, the witness reports only the differing groups. **book** covers the whole terminal reconstruction, **account** the selected history, **activity** the selected activity, Journal view and all accounts at the agreed stops. These groups overlap. A changed opening is a different failure. It must not be treated as a valid disagreement. Keep failed packets and the cause private until redacted and reviewed.

Report the revision, mode, counts, collection routes, clock bounds, missing media or references, dissent, first refusal, shared dependencies and which steps were observed independently. Never publish prompts, names, addresses, private logs, file digests, raw posts, challenge material or openings. Record unknowns as **INCOMPLETE** and unattempted checks as **NOT RUN**. No two matching files or reports can authorize a release.
