# Rebuild the Journal after losing the original station

**Optional cross-check for a completed [two-holder comparison](range-pair.md).** Imagine losing both reader machines after the exercise. A replacement has the ordinary responses and a small set of separately retained values. Can it reconstruct the same book and selection the two holders actually compared, even without the old reader directory, comparison log or account export?

This route asks more than [ordinary recovery](range.md). Loss of a witness, a pin or a station check value prevents this *additional comparison*. It never stops someone reading their own archive through the ordinary independent reader. The witness has no account authority. This is a local trial, not authentication of a checkpoint, control of an account or permission to spend.

[Reproduction](#repeat-with-invented-data) · [Comparison](replacement-core.mjs) · [Command](replacement-journal.mjs) · [Isolation](range-room.py) · [Tests](replacement-core.test.mjs)

## What to keep

| Time | Keep privately, apart from the service |
| --- | --- |
| Before the cutoff | Your own response files, the SHA-256 of your exact original receipt, the previous block, program identities, height, round, independent reference, mode and reviewed source revision. For a linked trial also retain the full signed blocks, source for building the trusted inspector and an independently approved binary hash. |
| Each witness step | The six successive record pins in order. Confirm each on a separate channel as it happens. Retain the witness's earlier timing and source observations under their own procedure. |
| After comparing both recoveries | Three distinct private checks, one from the witness and one from each holder. Prepare these **before discarding access to the original stations**. Do not destroy anyone's originals for this test. |

This is a **new optional exercise**. Do not reopen an earlier volunteer's practice copy for it. If no independent source or witness is available, preserve the incomplete result. Keep all files, name choices, tags and hashes offline. Even a comparison digest could help someone guess the chosen name. Do not send files to a builder or post them to GitHub.

## Preserve the check values

Follow the normal procedure through the final comparison. Use a trusted checkout, Linux with user namespaces, Node 24, Python 3, bubblewrap and the [reader prerequisites](range.md#reproduce-the-public-exercise). Use an offline guest. Every variable below represents either a public mode, revision or height, or a **private absolute path**. Use new private directories with permissions 0700. Keep the filename of the selection unrelated to its content. Do not enter a name into shell history.

For each station, set the same mode, original 40-digit source revision REV, terminal height N and files from its retained plan. Each PIN variable refers to a file with one original 64-digit digest. The challenge and comparison pins are the digests of the **records**, not of the log files. A and B each receive the final comparison pin independently after the witness has checked both openings.

~~~bash
set -euo pipefail
umask 077
plan=("$MODE" "$REV" "$N" "$ROUND" "$REFERENCE" "$ARRIVE_PIN" "$READY_PIN"
      "$OUTAGE_PIN" "$CHALLENGE_PIN" "$FREEZE_PIN" "$COMPARE_PIN")

# Witness, with the complete six-event log
unshare -rn node replacement-journal.mjs witness "${plan[@]}" "$COMPARE_LOG" "$W_CHECK"

# A and B, each on their own station with the original five-event log
unshare -rn node replacement-journal.mjs a "${plan[@]}" "$FROZEN_LOG" "$MY_OPENING" "$A_CHECK"
unshare -rn node replacement-journal.mjs b "${plan[@]}" "$FROZEN_LOG" "$MY_OPENING" "$B_CHECK"
~~~

The witness must reopen both frozen commitments under all six separately obtained pins. A and B each verify their own opening against the original freeze and the first five pins. They use the separately received comparison pin in their own checks. Keep the three private outputs separately. Their values **must differ** because the role is included. None contains an address, amount or post. These digests are not signatures and do not prove separate control. Someone with all the data could manufacture all three. An independent witness must still establish who held what, when and through which channels.

## On the replacement machine

Use a clean, offline guest. Copy only the retained ordinary files and the separately held inputs above. Leave behind the old machine, stored record logs, station secret, opening, previous receipt, views and account database. Aggregate checks are private too. Try first with one holder's copy and separately with the other's, each with the correct receipt digest. Exchange no account data between them. Use the original mode throughout. A linked trial cannot silently drop its signed bodies. An original two-height trial cannot drop one of its proofs.

~~~bash
checks=("$W_CHECK" "$A_CHECK" "$B_CHECK")
archive=("$PARENT" "$PROGRAMS" "$ORDINARY" "$KEPT_RECEIPT_SHA" "$NEW_EMPTY_DIRECTORY")
# For linked modes only, append the three independently approved inputs.
extra=()
case "$MODE" in
  *linked-*) extra=("$BODIES" "$INSPECTOR" "$INSPECTOR_PIN") ;;
esac
unshare -rn node replacement-journal.mjs restore "${plan[@]}" "${checks[@]}" \
  "${archive[@]}" "${extra[@]}" < "$LOCAL_REQUEST"
~~~

The reader starts three isolated processes. The first must regenerate a receipt matching the older digest. The second replays all accounts. Only then may the third use a private selection, read through standard input. The comparison covers **every account**, the selected profile, history, original posts and a transfer with five positive components. It reuses the earlier answer calculation. The social reader separately rewinds changes of holder. It checks the original writer, who received a credit at that moment and who now holds the name.

On success, open **private.html** inside the private directory while disconnected. Use Posts, Activity and Transfers in both languages. Try a missing bookmark and an unavailable attachment. No image is fetched. The output directory also contains the reconstructed private records. Keep the whole directory protected, including after an interrupted attempt. A wrong selection, missing input, substituted role, lost stage or disputed transfer is a reason to stop. A failed command creates no accepted Journal. Preserve the first failure and use a new directory to retry. This check compares an old trial. It does not establish the newest chain.

## Repeat with invented data

~~~bash
unshare -rn node --test --test-concurrency=1 replacement-core.test.mjs range-pair.test.mjs
# Define isolated and build tools using the Linux setup in range.md.
isolated replacement-drill.mjs "$tools/ordinary" "$tools/outside"
~~~

The [Linux exercise](replacement-drill.mjs) keeps each receipt digest before arrival. It uses both receipt collection routes, ends the trial listeners, performs the comparison and prepares two new reading directories. It expects the same Journal for both copies. A damaged digest, a duplicate check value, a substituted check and an unrelated valid selection must not produce a page. This is one operator simulating loss.

**26 December JavaScript evidence.** The three new test groups ran with the existing reader on the public 12-block example. They exercised 61 refusals. Six existing comparison groups still passed under the same adapter. Two simulated replacement directories produced identical pages for 17 receipts. The earlier writer and like recipient matched each other. They differed from the new holder. The separate command exercise included 27 rejections. All five damaged archive components and a wrong receipt digest stopped before the selector read. The page script checked English and draft Japanese with an absent bookmark. File, process and DOM adapters stood in for the operating system and browser. The actual Linux drill, fresh browser runs, linked and two-height replacement runs, new hardware, independently operated archive and witnessed outage remain open.

Publish only the reviewed versions, source independence and shared dependencies, coverage, reboot and outage observations, whether the results agreed, any lost inputs, dissent, first failure and checks not run in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). No real funds, signing or public activation.
