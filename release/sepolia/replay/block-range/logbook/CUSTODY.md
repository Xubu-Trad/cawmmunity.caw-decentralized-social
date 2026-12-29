# An offline challenge for a held username history

[Use two holders and an outside witness](TRANSFER-VISIT.md) for a fresh funded transfer exercise. It requires commitments before restart and compares both answers before a private name is selected. Either holder may still use the standalone recovery path.

[Different readers and ordinary archives](custody-dual.md) give the receipt holder and transaction holder separate recovery paths without historical storage queries. Choose a single procedure before the outage.

[New recovery and witness instructions](custody-witness.md). One holder can rebuild the public account book even when the other holder and witness are unavailable. Keep private recovery separate from claims of independent custody.

**For a fresh round** use the [holder instructions](custody-intake.md) if your archive can serve historical storage proofs. The table-based and receipt-only alternatives below use different agreements. Keep the same evidence policy for both holders throughout the run.

The important question is who already held the records before the builder disappeared. A verifier cannot answer that from program output alone. This exercise makes the restored contents comparable and disagreements testable. The [outside request](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7895613526) remains open.

## What changed

The two small local trials have 170 blocks. The prior cross-engine check covers 11 account views. The new reader recomputes **every post-setup height from 5 through 170** from ordinary block, receipt and terminal account-proof responses. It checks the earlier 11-view commitment before opening the new comparison. The other 155 snapshots come from the same authenticated receipt history. They have not been checked by two execution engines at every height.

Each row includes the original header hash, current name records and post bodies through their canonical view digest, wallet and pool fields, receipt and failure counts, token holders, and public actions at verified receipt positions. A holder can open the acquired name or choose a different name privately. The output lists only changes, so a quiet period does not repeatedly print the same account. It keeps authorship at the height of publication. Amounts are local trial units. Do not total cumulative earnings as additional spendable credit.

The [local result](results/held-recovery.json) has two recovered names, 29 receipts, two failures, three publications and 12 changes to the transferred account **per trial**. At 19 → 20 the owner and epoch change. Credit, stake, direct earnings, rewards, pending amounts and the earlier post stay with the username. Both runs first withheld the transfer receipt set. Neither the partial input nor the transfer from the other history worked. Supplying only the matching missing record restored the account. A response reused against a changed challenge failed. The receiver ran in a new network namespace with read permissions limited to the code checkout and the temporary inputs, excluding both original directories.

**One operator owned both copies.** The comparison was prepared locally after the original rehearsals. The custody question remains open. There is no real value, private message restoration, nonce recovery, new execution replay, or public finality claim. Four terminal program account proofs bind the program identities. They are not storage proofs of every account. Use [the storage checks](RECONCILIATION.md) when those additional records exist.

## Reproduce without our files

Use Node 24 in a clean checkout. These commands only open the included **invented** 12-block control. They do not demonstrate that anyone retained an original trial. They require no keys, website, account export or RPC endpoint.

```bash
cd release/sepolia/replay/block-range/logbook
node --test custody.test.mjs recover.test.mjs activity.test.mjs
get() { node -p "require('./example/pins.json').$1"; }
pins=(example "$(get tip)" "$(get binding)" example)
files=(example/blocks.ndjson example/receipts.ndjson example/proofs.ndjson)
node custody.mjs commit "${pins[@]}" "${files[@]}"
prior=2a04c036a062ef154505626356c7ce8b9dc1793ecb98bdc3c25340134def3785
q=$(node -p "'ab'.repeat(32)")
response=$(node custody.mjs answer "${pins[@]}" "$prior" "$q" "${files[@]}" |
  node -p "JSON.parse(require('fs').readFileSync(0)).response")
node custody.mjs verify "${pins[@]}" "$prior" "$q" "$response" "${files[@]}"
node custody.mjs read-transfer "${pins[@]}" "$prior" "$q" "$response" "${files[@]}"
```

This self-comparison is just a smoke test. The synthetic name is `mist`. The account changes hands at block 12. The CLI tests also check missing data, a different tip, a wrong role binding, challenge replay, restoration from split inputs, selection and no partial output.

## Independent operator procedure

1. Use [the original-trial prerequisites](README.md#independent-run-on-a-retained-local-trial) for your privately held copy. Record how and when you had it, who controls it, and how you authenticated the original terminal block and ordered program binding separately. Identify the matching previously compared 11-view digest, `completeViewsSHA256` in [first](results/stop-first.json) or [second](results/stop-second.json), from a separately trusted revision. If the original records or pins are absent, return **NOT RUN** for original custody. Do not substitute the example, a replacement from us, or a new fork.
2. Prepare shell arrays as below in a private environment. Use hash-only blocks 1–170, the complete nonempty receipt sets and the four ordinary terminal program proofs. The files may be partitioned or reordered. Convert individual receipts first using [the fragment reader](FRAGMENTS.md). Keep the raw responses local.
3. Run `commit` and preserve its commitment on a separate medium. Record the time separately. For an ongoing rehearsal do this *before* disconnecting the producer. For an old archive, report the actual commitment date and separate pre-outage provenance. A later commitment cannot retroactively establish earlier custody.
4. Stop the builder and its RPC, remove access to its paths and disable external networking on the restore host. Have an independent reviewer issue a fresh 32-byte public challenge in lower-case hex after the cutoff. Do not use signing material. With the prior commitment and challenge, run `answer` in a clean process. Exchange the aggregate response privately with the other operator **before** revealing their expected value. The other operator runs `verify` on their independently held files. A changed history, reused response for a different challenge or wrong commitment returns status 2 with empty stdout.
5. Read the transferred account locally with `read-transfer` or supply one exact name to `read` over stdin. Review both sides of the transfer, including the earlier writer, the terminal stake and earnings, balance, posts and reactions. Keep this output private. Treat all text as data, never executable HTML. Try withholding the block 20 batch, replacing it with a different history and restoring only the matching record. Note exactly which attempts failed.

```bash
umask 077
pins=(trial "$TIP" "$BINDING" "$CONTROL")
files=("$BLOCKS" "$RECEIPTS" "$PROOFS")
node custody.mjs commit "${pins[@]}" "${files[@]}"
# PRIOR from the retained receipt. CHALLENGE from the reviewer.
node custody.mjs answer "${pins[@]}" "$PRIOR" "$CHALLENGE" "${files[@]}"
# RESPONSE comes from the second copy. Do not use your own response as outside evidence.
node custody.mjs verify "${pins[@]}" "$PRIOR" "$CHALLENGE" "$RESPONSE" "${files[@]}"
node custody.mjs read-transfer "${pins[@]}" "$PRIOR" "$CHALLENGE" "$RESPONSE" "${files[@]}"
```

Return the commit, OS and runtime, trial label, custody and pin provenance, acquisition and outage times, isolation method, aggregate counts, transfer and writer checks, negative cases, and earliest mismatch if any. State whether the observer was independent. Do not post raw data, credentials, private locations, names, addresses, individual amounts, or post text. Even a digest can link histories. Share a challenge transcript only by agreement for these test fixtures.

For a reviewer already holding **both** original trials, `node custody-check.mjs FIRST_DIR SECOND_DIR CHALLENGE` reproduces the local fault test on Linux with unprivileged user and network namespaces. Each private input directory outside the checkout has `blocks.ndjson`, `receipts.ndjson`, `proofs.ndjson` and the ordered `roles` array. This harness explicitly prepares its own controls. It always reports one operator. The held result is not a credential. Someone who saved equivalent derived rows, or copied another participant's answer, could also respond. Only separate human evidence can establish custody and outage conditions.

## A planned outage with two participants

Start with the [private cutoff card](custody-checklist.md). Each participant keeps their own. The [private file inventory](custody-inventory.md) shows which files must survive a restart and how to check them against the saved seal. For a first rehearsal, one independent observer may check the reference and witness the outage. Record this shared role and prefer separate witnesses when available. Use neutral labels and agree on the independent observer and actual outage criteria first.

[ahdmesh checked the original prerequisites](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7896536569) on 20 December 2026. He could not establish prior custody of either original 170-block history or the independently authenticated terminal and program pins. Both original commands are **NOT RUN** on his side. His earlier synthetic and execution results keep their earlier scope. An archive acquired now can only support a **new** exercise. It cannot fill the historical gap.

[`custody-round.mjs`](custody-round.mjs) reads two existing formats directly. One operator can use ordinary block, receipt and proof records while the other uses a private [retain.mjs](retain.mjs) store on an entirely different computer. It never dials a service, asks the other operator for a name, or falls back to a builder's archive. Each step reconstructs the history. The two operators exchange different values. Echoing the other party's response back to it fails.

### Before the outage

For a fresh trial, an independent observer can [establish the outside reference](custody-reference.md) from their own headers and four terminal account proofs without requesting names or receipts. Use the same round identifier for that check and this exchange. Keep the later outage challenge separate.

1. Agree on a future outage, software commit, two operators and separate storage. Each operator chooses their own reader and independently acquires their own complete records and expected pins. Document the provenance of the data, reference values and any shared upstream. If your source is a later copy, say so. No need for signing, login or credentials.
2. Agree on one supported local profile. Both require an independently authenticated tip and ordered four-program binding. The receipt profile requires the previous eleven-view comparison. The [prospective storage profile](#checking-storage-without-the-builders-account-summary) requires two complete state proofs instead. Do not take the reference values from the offered archive. **If either participant lacks the records or comparison, stop and report NOT RUN** for that trial. The public example below is useful for trying the commands immediately.
3. Use the observer's round identifier if already established. Otherwise one person generates a new public exercise identifier using `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Share it privately as `ROUND`. It is a correlation label, never a key. Use distinct roles `a` and `b` for this round. From the logbook directory, prepare one of the two source arrays on each computer.

```bash
set -eu
umask 077
pins=(trial "$TIP" "$BINDING" "$CONTROL")
# Choose one local input format per operator.
# archive=(held "$ROLES_JSON" "$RETAINED_DIRECTORY")
# archive=(records "$BLOCKS" "$RECEIPTS" "$PROOFS")
run_round() {
  local op="$1"
  shift
  node custody-round.mjs "$op" "$SIDE" "$ROUND" "${pins[@]}" "$@" -- "${archive[@]}"
}
run_round offer
# A and B are the two offer values in a, b order on both machines.
run_round confirm "$A" "$B"
```

Compare the two seals. If they match, retain the common seal and both offers separately from the records. Have each participant independently record the date, ordered offers, seal, storage operator and the planned outage boundary before any service stops. Prefer a third witness or independently timestamped records. Do not publish the raw messages, even as links to a private directory.

Before the cutoff, each person opens a clean offline shell and reloads the variables and function from their own private notes. Run the following only in that fresh process.

```bash
run_round ready "$A" "$B" "$SEAL"
```

The new operation replays the stored history, checks the saved order and seal, and confirms both snapshots in storage mode. It prints only local status and aggregate counts. Ask the other person to repeat the check on their computer, then record both confirmations. The command cannot inspect their disk or prove the timing. It does not issue a challenge or produce a private account.

### After the outage

Disconnect the original builder services and deny access to their paths on both restore machines. Each operator reopens a fresh offline process. A reviewer now chooses a second fresh public random value `CHALLENGE`, separately from the exercise identifier. Exchange only the two response values privately. Re-enter the shell variables, arrays and helper above from the saved instructions if using a new shell.

```bash
run_round answer "$A" "$B" "$SEAL" "$CHALLENGE"
# PEER is the other participant's response for this challenge.
run_round check "$A" "$B" "$SEAL" "$CHALLENGE" "$PEER"
# Use a new, private file. Never share this output.
(set -C; run_round restore "$A" "$B" "$SEAL" "$CHALLENGE" "$PEER" > transfer.private.json)
```

Repeat on a working copy after withholding a receipt, changing the challenge, reversing the roles or using your own response. Each should refuse with exit 2 and empty stdout. Restore the original record from your own holdings and retest. Check that the earlier writer, stake and positive earnings survive the ownership change. Report aggregate results, blockers and any shared dependencies. A comparison can be simulated by a single operator with all the data. Neither a role label, matching response nor a local clock proves separate operation, chronology or actual absence of the builder.

### Public control and local evidence

[Try both input formats without private records](custody-practice.md). The Linux command `node custody-practice.mjs --check` also withholds and restores the transfer receipt. Two reviewers can prepare their own inputs with different storage formats.

To practice now, replace both arrays with the following. The 12-block invented history has no connection to the older custody question. Each participant should still use their own checkout and record the inputs independently. The two test sides can be exercised unattended with `node --test custody-round.test.mjs`.

```bash
pins=(example "$(node -p "require('./example/pins.json').tip")" "$(node -p "require('./example/pins.json').binding")" example)
archive=(records example/blocks.ndjson example/receipts.ndjson example/proofs.ndjson)
```

For a Linux lab that already has both private trial stores, `node custody-round-check.mjs "$RECORDS_PARENT" "$RETAINED_PARENT"` runs the single-operator [fault exercise](custody-round-check.mjs). Each root contains `first` and `second` directories, each with a private `roles` array. Each record directory has the three NDJSON files. Each retained directory has a complete `partial` store from the interruption trial. The two input roots must be separate and outside the code checkout.

[Our earlier receipt run](custody-round.local.json) at `82103221` covered 24 fresh subprocesses across two histories. A retained on-disk store reopened against differently packaged NDJSON, with network access isolated and the other side's path denied. The private recovered histories matched. Both histories rejected reflection, a different exercise, reversed offers and replay against a different challenge. The test reports one operator, no external identity proof and no public finality. Actual participation by an outside operator remains open.

## Checking storage without the builder's account summary

For a new rehearsal there is a second way to enroll. Use `trial-state` on **both** machines. The eleven-view comparison file is unnecessary in this mode. Each receiver needs its own independently authenticated last block hash and ordered program binding, the ordinary history and two complete [storage frames](../state/README.md) at 97 and 170. Do not accept pins supplied only by the archive. Resolve disagreements before the cutoff. The reader cannot establish who authenticated a pin.

The reader reconstructs 166 receipt-derived views. It opens the state root at each of the two selected heights through the linked headers and checks all four programs. It compares both name holders and epochs, balances, stake, direct earnings, rewards, pending amounts, pool totals, backing, token supply and recorded post authorship. Comparing the two later storage states does **not** prove the entire 166-view sequence. Ownership immediately before and after the handoff at 19 and 20 comes from the receipt reconstruction. A wallet nonce is outside the result. This remains a small local profile with fixed lengths and action counts.

Use the [planned outage procedure](#a-planned-outage-with-two-participants), with only the following change before the first offer. Each participant chooses one input form and supplies their own bounded snapshots. Neither participant needs a file from the other's computer to prepare the offer.

```bash
pins=(trial-state "$TIP" "$BINDING" "$FRAME97" "$FRAME170")
# archive=(held "$ROLES_JSON" "$RETAINED_DIRECTORY")
# or
# archive=(records "$BLOCKS" "$RECEIPTS" "$PROOFS")
```

The exchange commits to the storage policy, the two heights, the independently chosen pins and every reconstructed row. Equivalent proof encodings can give the same result only after each has been checked against the state roots. An offer under the original receipt policy cannot be used in the storage round. Losing one snapshot, reversing them or supplying another history's snapshot stops the read, even with a matching answer from the other participant. No partial account goes to standard output. Keep the earlier eleven-view exercise as a separate cross-engine comparison wherever the independently obtained comparison digest exists.

### Reproduce the controls

From this directory use Node 24. No dependency installation, wallet, RPC endpoint or original trial file is necessary for the first command. For a two-person dry run, use the same role, exercise, challenge and response procedure above with these public **invented** inputs.

```bash
node --test custody-state.test.mjs custody.test.mjs custody-round.test.mjs
pins=(example-state "$(node -p "require('./example/pins.json').tip")" "$(node -p "require('./example/pins.json').binding")" example/before.json example/after.json)
archive=(records example/blocks.ndjson example/receipts.ndjson example/proofs.ndjson)
```

The example checks storage at 11 and 12. A Linux operator with the original trial stores can repeat the isolated fault exercise with `node custody-round-check.mjs "$RECORDS_PARENT" "$RETAINED_PARENT" "$STORAGE_PARENT"`. Add a private directory containing first-97.json, first-170.json, second-97.json and second-170.json in the reader's frame format. This lab command uses known test pins and copies the matching frames into temporary private directories. Its two cases use the same original proof source. Use the two-person procedure above for any independent attempt.

The [two storage results](custody-state.local.json) at `b8706f39` each used 15 isolated processes. Both recovered the original writer, positive financial components and 12 changes to the account. Both stopped on a missing snapshot, a different trial or a reversed pair. A second operator still has to demonstrate pre-outage custody. The [R-08 review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7897122788) independently verified eight views on an earlier two-height synthetic exercise. Its original funded custody result was **NOT RUN**.

### Reopening the records before cutoff

In the [21 December rehearsal](custody-ready.local.json) the same operator ran both modes across the two original local histories. Each retained directory reopened alongside a separately packaged record stream. Each side ran its own readiness check with network access disabled and the peer directory inaccessible. All four comparisons refused a wrong saved seal before issuing a challenge. Both names, all three publications, the earlier writer and the stake and earnings checks matched after the simulated cutoff. The two failed transactions in each 29-receipt history are expected inputs.

Each history used 15 fresh processes in receipt mode and 18 in storage mode, 66 processes in total. This is still one person and two histories. [The private cutoff card](custody-checklist.md) records the facts the software cannot establish. A successful local rehearsal leaves the independent custody gate open.

### What to return

Report the exact revision, input mode and heights, how the pins and storage were independently held, the agreed cutoff, how the builder and network were made unavailable, the aggregate counts, which checks failed safely and any shared sources. Keep individual records, amounts, transcripts, credentials and paths private. Classify a newly retained copy as a prospective test. It cannot establish custody during the original outage.
