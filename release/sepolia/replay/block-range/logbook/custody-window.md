# Can a holder still reopen after reboot?

This additional Linux check compares an earlier private inventory with one reopened on a later kernel boot. It never reboots a machine. Use a dedicated recovery computer you control and only restart it when safe. Each [holder](custody-witness.md) remains able to recover without another person's permission. This is **optional evidence** for an independent observer.

**Limits.** A process restart on a healthy clock is insufficient. A Linux guest can restart without its host. Copying the files to a newly started machine, fabricating a clock or supplying false reports can fool this check. It authenticates neither a device nor an outage. A credible external observer must still inspect separate storage and the loss of builder access. Do not publish any files or inputs. The private readings include exact times and uptime. No hardware ID, boot ID, name or network request is needed.

## Before and after the planned restart

Run from the logbook directory using Node 24.20 on PATH and Python 3.10+ on a trusted Linux host. Use the [ordinary agreement](custody-intake.md#make-the-pre-outage-agreement) first, through recording both inventory cards. For [different formats](custody-dual.md) exchange both independently recorded seals. Put the two records in a new private, persistent directory outside the held data. Use absolute canonical paths and disable tracing and shell history. Preserve the exact revision, arguments, local records and separate inputs in trusted notes. Do not source external shell text.

~~~bash
umask 077
set -C
# Original storage method. SIDE is a or b. MODE is records or held.
inputs=("$KIND" "$MODE" "$ROUND" "$FP" "$ROOT" "$CARD" "$PIN" "$A" "$B" "$SEAL" "$REV")
# For split-canonical instead, a uses receipts and b uses full bodies.
# inputs=("$ROOT" "$ROUND" "$FP" "$REV" "$SA" "$SB")
# Enter a conservative clock error ERR in whole milliseconds for each sample.
python3 -I -B custody-window.py before "$SIDE" "$CLOCK_DIR" "$ERR" - "${inputs[@]}" > "$NOTES/pre"
~~~

Record the returned pin as BEFORE out of band with the observer **before** the restart. Continue only with their acknowledgment. Keep the service available until the later witness arm. After restart reconstruct the same inputs from trusted notes while disconnected. The reader opens and verifies the held data again. It never accepts an old arrival file instead of a fresh local read.

~~~bash
python3 -I -B custody-window.py after "$SIDE" "$CLOCK_DIR" "$ERR" "$BEFORE" "${inputs[@]}" > "$NOTES/post"
~~~

Give the observer the second pin over a separately authenticated channel before proceeding to witness lock. Keep both records. Finish the normal [witness sequence](custody-witness.md#two-holders-and-a-separate-witness) or [split exercise](custody-dual.md#witness-in-a-separate-environment). The observer must retain all five witness pins independently as each stage occurs. No new account access is required.

The lower bound on boot time is the beginning of the second sample less its uncertainty, kernel uptime and a millisecond for truncation. It must be strictly later than the end of the first sample plus uncertainty. Include drift, clock synchronization and resolution in the bounds. If the clock stepped without a credible bound or the intervals overlap, stop. Never reduce the uncertainty to obtain a pass.

## Private review

Use private, unmodified copies of the four holder records and five witness stage files together in one private directory (0700, files 0600). The reviewer obtains the expected plan context separately as CTX and all nine pins from their earlier commitments. Check the original witness audit and both recoveries too.

~~~bash
python3 -I -B custody-window.py review "$CHECK_DIR" "$REV" "$CTX" \
  "$A0" "$A1" "$B0" "$B1" "$LOCK" "$ARM" "$STOP" "$ISSUED" "$FINAL"
~~~

The Python review checks the two intervals before lock, commitments, order of all five events, challenge generation, role assignments, outcomes and counts against the earlier pins. The public 12-block example and historical nonstandard storage method are practice only. Real attendance requires the ordinary trial or canonical split profile. A positive result is a consistent private record. Inspect provenance, custody and observed availability separately. Do not post the exact time records.

## Checks

~~~bash
unshare -rn -- python3 -I -B custody-window.test.py -v
~~~

Tests use invented reports and the local clock, compare JavaScript and Python, and refuse same-boot reuse or replacing any of the nine earlier commitments. No person or device is attested.

## Local observation on 21 December 2026 UTC

In the [one-operator practice](custody-window.local.json) at `3ac396fafed80fd95f3d1896003b9800007f2640`, a new command under the same Linux guest boot could **not** record a later reading. After a later guest boot, each of the two private stores reopened. The unassisted readers produced byte-identical books. The JavaScript witness audit and Python comparison of nine pins agreed. All 12 blocks, 17 receipts including one revert, eight views, two names, two posts and six changes are from the public invented example.

This was a Linux guest restart, with no observation of a physical host restart or independent time source. The example data service was already gone before the comparison. This cannot count as an observed cutoff. The [separate route check](custody-cutoff.md) explicitly requires that all agreed services still answer before arming.

## Later guest restart and disconnected comparison

On 21 December 2026 the two formats reopened after a Linux guest restart for the example and both historical retained-zero trials. The two earlier trials resumed after withholding a response during intake. Each restoration without the peer matched the full book from the other format. The [local record](custody-disk.local.json) includes the original wrapper failure and the separate successful audit. Only the invented case included live cutoff probes. These are same-operator checks. No inference about physical power loss, separate sources or an independent witness is warranted.
