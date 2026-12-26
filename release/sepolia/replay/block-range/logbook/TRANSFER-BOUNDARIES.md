# What travelled with the name?

[Use two holders and an outside witness](TRANSFER-VISIT.md) for a fresh funded transfer exercise. It requires commitments before restart and compares both answers before a private name is selected. Either holder may still use the standalone recovery path.

A balance at the end cannot tell a buyer what was in a name when it changed hands. A holder can now check the state at the end of the block before each funded writer transfer, the transfer block itself and the agreed end. **Keep those proofs while a state archive still has them.** Reopening the five ordinary files later cannot create a missing proof.

[ahdmesh's 36-block Geth exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8092416884) is why this reader accepts a chosen end instead of assuming a particular 12- or 170-block script. The deleted source cannot supply this new evidence retrospectively. The existing [fixed two-proof reader](TWO-PROOFS.md) and [five-file reader](range.md) still work.

## A fresh exercise

Use a disposable local history with the four reviewed programs, a separately chosen first block parent, an earlier observed stop and a later stop. Keep the runs in [#73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) separate. Volunteer for one role in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Do not start an outage until the source, two holders and an outside observer agree they are ready. The builder must have no role in collection, selection, custody, repair or recovery. No real funds, network deployment, new signatures or keys are needed by this reader.

1. **Observer.** Use [watch](WATCH.md) to retain two ordered observations, including the earlier prefix. Choose the earlier stop at or before the block preceding the first funded writer transfer. Obtain the intended last tip outside either holder's copy. Check the program references with both readers in [range](range.md). Keep the header and account proof files, the two reference digests, and the earlier and later observation seals separately. Record the reviewed code revision, source identities, prior relationships, times with uncertainty and any shared infrastructure. Make a small card.
2. **Each holder.** Receive the agreed card and independently confirm its exact digest on an already authenticated channel before collection. Use the later observation's reference and your own chain data for the ordinary five files. Seal them before collecting the supplement. Neither holder should receive the other's files or a name to search for.
3. **Before cutoff.** Obtain the missing state paths directly from your own archival node. Keep an independently protected copy of each receipt's digest away from the source and working disk. Confirm that each holder can reopen after a restart. Give the outside observer separate, time-ordered evidence of holding the exact material before any stop. Agree the end again if activity has moved past it.
4. **After witnessed loss.** Disconnect the source and builder services. Record what stopped and when. From a clean working environment, each holder checks their own inputs and answers the same fresh private challenge before any name is selected. A disagreement, inaccessible earlier digest or missing proof stops the claim. A challenge binds a comparison to this conversation. It cannot identify the person who answered.
5. **Read locally.** Only after both reports are fixed, choose the same eligible name in private. Compare the writer, holder at action, credited name, holder at the last proved block, ownership periods, balances, earnings and missing references. Open pages offline with a clean profile and no extensions. Report missing pictures independently of text and account recovery. A holder can still copy data they previously saw.

### Commands

Linux, Node 24.20.0. Run from this directory with absolute, disjoint paths in private directories on your own machine. Prepare the dependencies in [range.md](range.md) before disconnecting. A PIN below is a file with one lowercase SHA-256 digest, no prefix. `sha256sum "$FILE" | cut -d' ' -f1` prints it. File names are examples of variables, never account names. Use new output files. The two observation arrays are from [watch](WATCH.md).

~~~bash
set -euo pipefail
umask 077
unshare -rn node transfer-station.mjs witness "$PARENT" "$ROLES" "${point[@]}" "${new[@]}" "$CARD"
# Confirm CARD_PIN independently. An archive cannot supply its own trust reference.
~~~

On each holder's machine, ARCHIVE is the five-file directory. ORIGINAL is its earlier `range-reader.mjs seal` receipt. ORIGINAL_PIN is the separately kept digest of that receipt. SIDE must be a new directory for the proof set. PORT identifies a local archive on 127.0.0.1. WORK is a private, initially absent directory. Keep one writer and do not sync partial files to another machine.

~~~bash
set -euo pipefail
umask 077
input=("$CARD" "$CARD_PIN" "$ARCHIVE" "$ORIGINAL" "$ORIGINAL_PIN" "$SIDE")
node transfer-station.mjs start "${input[@]}" "$WORK" "$PORT"
# Only if interrupted, a replacement must prove the same states by hash.
# node transfer-station.mjs resume "${input[@]}" "$WORK" "$OTHER_PORT"
unshare -rn node transfer-station.mjs retain "${input[@]}" "$INVENTORY"
# Keep INVENTORY_PIN separately before the stop. Reopen once before and again after.
held=("${input[@]}" "$INVENTORY" "$INVENTORY_PIN")
unshare -rn node transfer-station.mjs check "${held[@]}"
~~~

Alternatively, skip start/resume when you already hold a separate private directory containing **only** `slots-N.ndjson` for each nonterminal required height N. One complete proof result per line. No headers or transactions belong there. The receipts determine the set of heights. Do not use a fresh copy obtained after loss as evidence of earlier possession.

~~~bash
# After the observed stop. CHALLENGE is a fresh, private 32-byte random value in PIN format.
unshare -rn node transfer-station.mjs answer "${held[@]}" "$CHALLENGE" "$ANSWER"
# Compare the two ANSWER files privately. CHOICE is typed or stored only on the offline reader.
unshare -rn node transfer-station.mjs page "${held[@]}" "$PAGE" < "$CHOICE"
~~~

Neither acquisition command takes a selector. The proof source learns the program addresses, block hashes and storage keys for the **whole book**. That may reveal public activity and timing. Never send it a username or the selection file. Keep answers, pins, posts, addresses, receipts and screenshots private. Publish only revision, roles, shared dependencies, UTC order, counts, first failed step, objections and limits. If the later external reference is lost along with the archive, a complete older archive and its own matching record can still pass as history.

## Reproduction

~~~bash
unshare -rn bash -ec 'ip link set lo up; exec node --test --test-concurrency=1 transfer-boundaries.test.mjs transfer-station.test.mjs'
~~~

* The 17-block invented book has two names, three posts, 24 receipts and two writer transfers. At heights 11, 12, 15, 16 and 17, the reader checked 36, 36, 39, 39 and 39 slots. The selected ownership periods were 1, 2, 2, 3 and 3. Credit, stake, direct earnings, rewards and pending were positive and identical on either side of each transfer. Pending is already included in credit.
* On the 14-block exercise the first local service stopped returning proofs at height 12. A second local server could finish with only the height 12 proofs, reusing the checked height 11 responses. Both listeners were gone before the offline reads. Two encodings produced different inventories, identical challenged answers and identical pages. Truncating one holder's height 11 proof then prevented their page while the other still reopened.
* The old 14-block copy opened with its original pins. It failed under the retained 17-block digest. A different valid 17-block branch, wrong observation order, wrong or repeated state proofs, an unrelated selection and a swapped inventory were refused.

**Local controls only.** One operator constructed the inputs. No independent archive, authenticated public checkpoint, observed infrastructure loss, transaction-body association or execution replay follows from this test. One state per block cannot isolate changes within it. The reader stops on inconsistent block-end values or periods. It cannot exclude an intervening change that cancels out. It supports the existing range limits and at most eight distinct checked heights, with at least one writer handoff positive in all five fields. Larger or unsupported histories need another exercise. No test grants release authority.
