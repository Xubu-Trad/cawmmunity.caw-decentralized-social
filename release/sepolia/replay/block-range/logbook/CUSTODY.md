# An offline challenge for a held username history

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
