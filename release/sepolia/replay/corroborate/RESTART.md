# Reopen both history windows

The [restart reader](retained.mjs) rechecks **every retained link after the first two checkpoints**. Checking only the newest proof could leave an unreadable earlier proof unnoticed. Supply two or three proof triples in the order you retained them. Each triple has the directory, witness fingerprint and storage fingerprint. The expected sequence and pins must be retained outside the supplied archive.

On 17 December 2026 at 01:18:26 UTC the two sources answered at Sepolia execution block **12,352,904**. A committee update at 11,811,361 with 470 participants vouched for the checkpoint at **11,811,296**. Its execution state committed to block 12,351,160 and the earlier beacon root at 11,809,376. The prior pair separately ties 11,809,376 to 11,809,248.

The [single observation](reference-restart/seen.json) reopened byte for byte in a new process. A [historical repeat](reference-restart/verified-again.json) differed only in its time classification. We then checked the [four retained observations](reference-restart/restart.json) and [both proof pairs](reference-restart/two-current.json) on restart. Each step checks both EIP-2935 and EIP-4788 using PublicNode and ethPandaOps records. The two implementations verified four account proofs per window and six storage openings across both sources per window. [51 changed proof inputs](reference-restart/refusal.json) were rejected by the second reader at the new point.

## Reproduce

Use the [same prerequisites](WINDOW.md#reproduce-from-the-public-files) in the corroborate directory. Supply the 35 pinned committee input files in `HISTORY` and cache the pinned packages. The tests of request shape run without those inputs. Each mode reopens the full committee lineage once.

~~~bash
set -eu
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
sums="$PWD/../checkpoint-cases/periods.sha256"
(cd "$HISTORY" && sha256sum -c --quiet "$sums")
p1=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
p2=f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd
p3=2d21b236f3e171b4eddf4507dc90c17d5752535babf6c885e7714124816adcee
p4=fdb0a74263aa71c158542326f7993b5d4efa7c8ec3b01854a810779d7ad8d3f2
w3=1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b
w4=916e0884dcfe2d59c94b3f280fb437f683b968cca30f10c0b43e923f08e1a63f
chain=(source.json "$HISTORY" reference-lineage/checkpoint "$p1" reference-advance/next "$p2" reference-window/current "$p3")
end=reference-restart/fresh
node --test retained.test.mjs
node retained.mjs verify "${chain[@]}" "$w3" "$end" "$p4" "$w4"
node window-cases.mjs "$w4" "${chain[@]}" "$end" "$p4"
~~~

The first two checkpoints predate collection of paired storage proofs. They remain mandatory for this example. The reader validates all later witness and proof pins and rejects a missing link, duplicate proof or substituted file. The operator must know the intended last height and number of links. A shorter supplied sequence alone cannot rule out withholding a later valid tip.

Historical verification reports `HISTORICAL_ONLY`. The separate `current` mode requires the newest checkpoint to still be within an hour, including after proof processing. Never treat the recorded recency of this sample as recency today. Both modes depend on the original root policy. The copies here establish neither initial trust nor independent operation. Nothing in this experiment authenticates a local funded deployment, authorizes signing or activates a public protocol.
