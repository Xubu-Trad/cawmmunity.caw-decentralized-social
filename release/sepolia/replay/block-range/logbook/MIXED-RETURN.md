# Can a replacement machine read the same Journal?

**Optional local recovery check.** After a [mixed comparison](MIXED.md), imagine that both machines are unavailable. A still has ordinary blocks, receipts and final proofs. B kept separate intervals with proofs at five heights in this example. Each can independently reconstruct the selected account, balances and posts and compare them with the earlier full result. Neither needs the other archive, a website, a running provider, an earlier answer or any station secrets.

The holder must retain their **own** original backup, its original comparison receipt, an independently held digest of that receipt, the agreed program and stop list, and the small private values below. Preparation requires the witness and both holders while their original records remain available. Their copies may be kept offline. Anyone can still use the [single-store](range.md) or [interval](INTERVALS.md) reader without this extra evidence. No one gets authority over an account.

## Before losing a machine

Finish the [whole comparison](MIXED.md), including both opening checks. Preserve the original rejected attempts separately. Record what the witness actually saw, all clock bounds, routes and any [listener observations](RANGE-WINDOW.md). Never take a shared or public service down for this trial. All steps below use isolated Linux guests with Node 24, absolute separate paths, private directories (0700), single-writer storage and files restricted to their owner. Keep the revision, mode and heights fixed throughout.

Each party needs its own independently retained **SIX** directory containing only `arrive.pin`, `ready.pin`, `outage.pin`, `challenge.pin`, `freeze.pin`, and `compare.pin`. Record each as it happens. Do not regenerate earlier values from a later log. Retain the source and time of each record privately. Compare the final value on a separate authenticated channel. No secrets should be posted on GitHub.

~~~bash
set -euo pipefail
umask 077
ticket() {
  local role="$1"
  shift
  unshare -rn node mixed-station.mjs ticket "$LEVELS" "$POINTS" "$LAST" \
    "$MODE" "$REV" "$role" "$AGREED" "$SIX" "$@"
}
# Witness only. Check both openings against both frozen answers.
ticket witness "$COMPARE_LOG" "$OUT/witness.pin"
# Each holder separately. SIDE is a or b. Use only your opening.
ticket "$SIDE" "$FROZEN_LOG" "$STATION/opening.json" "$OUT/$SIDE.pin"
~~~

Transfer just those three private values by separate authenticated routes to each participant. Check the origin of each before placing them in **THREE** as `witness.pin`, `a.pin` and `b.pin`. Each participant then runs

~~~bash
ticket bundle "$THREE" "$BUNDLE"
~~~

Compare the resulting check value independently. Preserve **BUNDLE** apart from the nine files. An agreement here can detect a later mix-up. It cannot establish whether the original answer was right, who ran a command or when they ran it. Keep all the original evidence in private custody. The trial does not require destroying anything.

## After loss, on a clean offline guest

Use an empty **FRESH** directory. Mount just your original inputs and the retained private values read-only. No old log, private opening, working directory, prior balance, recovered HTML or installation of a provider is needed. Use a neutral local filename for the private selection. Do not type the spelling into a command, URL or public issue.

~~~bash
umask 077
unshare -rn node mixed-station.mjs restore "$LEVELS" "$POINTS" "$LAST" \
  "$MODE" "$REV" "$SIDE" "$AGREED" "$FOLDER" "$ORIGINAL" "$RETAINED" \
  "$FRESH" "$SIX" "$THREE" "$BUNDLE" < "$LOCAL_REQUEST"
~~~

The reader verifies the entire store and compares the retained values before reading the spelling from standard input. It recomputes the full ledger, selection and activity using the original challenge. All three private check values must match. A changed bundle that includes a changed ticket is insufficient. Only then can the reader write **private.html**. Open it in a clean offline browser without extensions. This file reveals account details and should stay local. If the command exits unsuccessfully, quarantine the attempt including any partial output. Do not reuse an output directory.

Check the text without photos or a bookmark file. A reaction may pay a different holder than the author or the present holder. The charge is split between the name and eligible stake. Storage at intermediate heights is inferred on A and checked at the agreed stops on B. This comparison has no verified outer transaction associations. Keep unverified replies unlinked and do not infer a network payer, actual execution or a current public balance. A loss of required receipts or storage stops the recovery. A lost picture does not erase the text.

## Reproduce without any participant data

~~~bash
unshare -rn node --test --test-concurrency=1 mixed-reader.test.mjs mixed-disk.test.mjs replacement-core.test.mjs range-pair.test.mjs
~~~

On 26 December 2026 the in-memory JavaScript runner passed all 17 checks in the three reader, replacement and pair suites. Its additional file and process simulation ran 37 command calls with 14 expected refusals. Two fresh output directories received identical offline pages. Wrong prior records, a holder swap, a changed bundle, a different name without the funded handoff and overwrite attempts failed. No old working directory was passed to either replacement. The [controls](mixed-disk.test.mjs) share one invented 17-block history, simulated clock, files, processes and boot ID. They do not count as a native Linux rerun, a browser test, a second operator or an observed outage. A single person can generate every file. Preserve the human custody record and unresolved objections in [the public review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). No keys, signing authority, live finality, public release or spending rights are recovered.
