# Two holders, a restart and a late challenge

> **For the proposed unsigned January exercise** use [the witness’s ordered checklist](WITNESS-DAY.md). It covers both reference calculations, private file collection, what to observe remotely, cold starts and stop conditions. No dates are agreed. The exercise uses the [frozen holder reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/8a90899caae23809bcbf53d13bddfd853a092549) and a separate preparation checkout. This general procedure remains available for a node-produced history.

Can each holder reopen the same funded history after the builder disappears? This is a **new** exercise. The [36-block single-operator run](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8092416884), [earlier practice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) and local controls below cannot supply missing records retroactively. No outage is scheduled.

Read the [shared notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) and [private participation guide](role-report/README.md). No public role announcement is needed. The local test source, holder A, holder B and outside witness should be separately controlled. Disclose overlaps in operators, upstreams, machines or reference sources privately to the other participants. Do not claim independence where control is unresolved. Do not arrange a shutdown of a public service. Only an agreed disposable local test source is in scope. The original builder should have no part in supplying references, running the stations, observing, repairing or choosing the answer.

## Decide what to keep before disconnecting

* Establish a fresh local trial on the four reviewed programs. Obtain the first parent, a point before the first funded transfer and the final block independently of the archives. Check origin, eligibility, earlier and later tips and the exact reviewed Git commit out of band. Refuse a stale head, an unknown origin or any disagreement. A digest in the same folder as a history cannot supply this trust.
* Each holder separately collects the original responses plus proof paths for every required ownership boundary. Follow [the collection procedure](TRANSFER-BOUNDARIES.md) through **check**, before the single-station answer command. Keep the eight `held` paths in the same order. A proof collected after the stop does not count as a held response. If a history has no eligible handoff or requires more than eight heights, report the limit. Never trim to a convenient account.
* Record how the end and the program code were checked. Verify that all stations agree on the same reviewed revision and outside card through pre-existing authenticated channels. Confirm the trial has no new activity after that end. Protect the witness record separately from the stations. Write down who actually saw each event, clock sources, time bounds, origin, common dependencies and disagreements.
* Each command runs in a fresh offline Linux namespace. Use Linux and Node 24.20.0 in this directory, with the reviewed checkout and dependencies available locally. Set each path variable to an absolute, distinct path. Use local private directories (0700), files (0600), one writer and new output paths. Keep each PIN file separate, one 64-character lowercase hex digest with an optional LF. Do not use temporary volumes for real observations. Copy records between disconnected stations only over the agreed private channel. Keep a separate copy of every stage digest before proceeding.

~~~bash
set -euo pipefail
umask 077
offline() { unshare -rn node transfer-ceremony.mjs "$@"; }
RUN=practice
REV=$(git rev-parse --verify 'HEAD^{commit}')
# Check REV against the agreed full hash on every clean checkout.
~~~

**Practice** is the default for tests, shared machines or simulated stops. For a separately witnessed exercise, everyone chooses `RUN=observed` before the first receipt. Do not relabel a run later. Commands below are separate steps on different machines, never a single unattended script.

### 1. Witness supplies the exercise identifier

Use fresh randomness and record it separately. Give identical SESSION and independently confirmed CARD_PIN inputs to both holders. Retain them yourself. Prepare LOG as a new empty private witness directory, with stage PIN files outside it. ERR is a conservative bound on local time uncertainty in milliseconds from 1 to 86400000 at each step. Stop if it is unknown. Time ranges must be strictly separated. Allow enough time for both uncertainties, never adjust a past record.

~~~bash
( set -C; unshare -rn node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))" >"$SESSION" )
mkdir -m 700 "$LOG"
~~~

### 2. Each holder commits before restarting

Choose ROLE=a at A or ROLE=b at B. Define `held` from the collection procedure on that machine. PRE records the exact original archive and supplement commitments, the content comparison, coverage and a session-specific boot marker. Keep its digest separately as KEEP. The witness must receive the two KEEP files (A0 and B0) and independently record their arrival **before either restart**. Do not send private pages or selectors.

~~~bash
holder=("$RUN" "$REV" "$ROLE" "$SESSION" "${held[@]}")
offline before "${holder[@]}" "$PRE"
( set -C; sha256sum < "$PRE" | cut -d' ' -f1 > "$KEEP" )
~~~

Both holders now restart their own Linux systems under observation. Recreate the shell variables and function with the same absolute locations and revision. Reopen the complete inputs under the original digest. Give the resulting ARRIVAL files to the witness as A1 and B1.

~~~bash
holder=("$RUN" "$REV" "$ROLE" "$SESSION" "${held[@]}")
offline arrive "${holder[@]}" "$PRE" "$KEEP" "$ARRIVAL"
~~~

Observed mode requires four different boot markers. Rebooting one machine four times could also give four different markers. Human evidence of custody and independent operation remains necessary.

### 3. Witness records the order of events

Lock both earlier commitments, arrivals, card, session and revision. Pause to retain the digest after each step. Confirm both successful reopens while all necessary originals still exist. Obtain agreement before any interruption. For practice use `CONSENT=practice` and `STOPPED=practice`. In an observed exercise use `CONSENT=prior-reopens-observed` only after both reopens and `STOPPED=builder-and-fallbacks-offline` only after actually observing loss of the builder, source and fallback services.

~~~bash
offline lock "$LOG" - "$ERR" "$RUN" "$REV" "$SESSION" "$CARD_PIN" "$A0" "$B0" "$A1" "$B1" "$LOCK"
# Both earlier receipts checked, both reopens witnessed and participants agree.
offline arm "$LOG" "$LOCK" "$ERR" "$CONSENT" "$ARM"
# Record actual stop, independent connectivity checks and what was unavailable.
offline stopped "$LOG" "$ARM" "$ERR" "$STOPPED" "$STOP"
# Only now create the random challenge.
offline issue "$LOG" "$STOP" "$ERR" "$ISSUED"
~~~

Give each holder a private copy of the four ordered JSON records in LOG and the independently checked ISSUED digest. Neither holder should receive the other's answer before committing their own.

### 4. Both holders reopen independently

Each holder reconstructs all names and histories from their own files, then commits the fresh challenged answer. No name, provider or live chain input is accepted. Give REPORT privately to the witness as A2 or B2. Stop if either fails. Do not let either station borrow a missing file or answer.

~~~bash
offline answer "${holder[@]}" "$PRE" "$KEEP" "$LOG" "$ISSUED" "$REPORT"
~~~

The witness checks both before disclosing either. Save FINAL separately. Independently reopen the complete log.

~~~bash
offline review "$LOG" "$ISSUED" "$ERR" "$A2" "$B2" "$FINAL"
offline audit "$LOG" "$FINAL"
~~~

### 5. Select only after comparison

Give the holders the last record (`review.json`) and separately confirm FINAL. Each holder verifies the entire log, rechecks their own response and only then reads the choice locally. CHOICE is a private single-line input available only on that station. Keep the page outside the evidence directory. No provider receives a name, name hash, bookmark or request for an individual account.

~~~bash
offline audit "$LOG" "$FINAL"
offline page "${holder[@]}" "$PRE" "$KEEP" "$LOG" "$ISSUED" "$FINAL" "$PAGE" < "$CHOICE"
~~~

Compare privately the chosen funded account, writer, controller at each post, holder and recipient at each handoff, available credit, stake, earned and pending amounts, periods, post order and reply parents. Pending is already in credit. Use the [offline reader](READING.md) to check saved links. Record unavailable pictures and incomplete references separately. An earlier-only page cannot establish current state. Keep the original builder offline through both reads.

## Report or object

Fix a separate private report from each station before comparing. Retain the revision, temporary role, practice or observed, order with time bounds, outside authentication, independence or overlap, counts, first disagreement, availability gaps and whether the selected account agreed. Public reporting is optional. Use [the group summary rules](role-report/README.md) and never equate a shared summary with independently confirmed evidence. Include adverse results and unresolved objections. Withhold all digests tied to the private run, files, identifiers, URLs, boot markers, names, balances and screenshots. The aggregate audit cannot know that anyone compared a selected account. A witness who can invent records can fabricate a transcript. A match alone cannot prove identity, external time, separate custody, loss of the builder, source authenticity or finality.

Failures leave the claim incomplete. Preserve every record, including partial writes. Never replace a lost pin with a fresh hash from the same log. Recheck clocks before retrying a step that wrote nothing. Start a fresh round after any evidence loss or change to the history. Losing the witness does not prevent either holder from using the [standalone reader](TRANSFER-BOUNDARIES.md).

## Repeat the local control

~~~bash
unshare -rn bash -ec 'ip link set lo up; exec node --test --test-concurrency=1 transfer-*.test.mjs custody-witness.test.mjs'
~~~

The automated practice uses one Linux kernel, alternate encodings and disposable local inputs. It rejects the other holder's receipt, swapped arrivals, issuing before the stop, the wrong previous digest, duplicate answers, an absent final record, an ineligible selection and loss of one holder's proof. The other copy still reopens. The page after review matches the original local page byte for byte. Automated checks cannot award independent reproduction, acceptance or release.
