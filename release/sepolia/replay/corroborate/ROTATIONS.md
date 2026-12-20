# Recovery when a beacon archive has holes

A service returned nine records to a request for ten. Another response contained periods 1143, 1145, 1146, 1147, 1149, 1150 and 1151. A reader relying on array positions would have misidentified several updates. A 404 for the batch beginning at 1372 and an empty success beginning at 1432 also left gaps.

## Public Sepolia result on 20 December 2026 UTC

| Check | Observed |
| --- | --- |
| PublicNode | Bootstrap and 251 of 338 updates. Compared with the complete historical control, 27 of the 251 signature slots differed. The next committees still agreed. |
| [ChainSafe supplement](reference-rotation/live-supply.json) | An explicit second collection requested 11 batches. Each matched the original locked file hash. Only 87 missing periods were used. |
| [Reassembled inputs](reference-rotation/assembled.json) | The committee sequence, including the bootstrap and all 338 subsequent committees, matched every public key and aggregate key in order. The assembled inventory contains fingerprints and provenance, never a finality decision. |
| [Signature and proof replay](reference-rotation/mixed-all.json) | Geth checked up to 342 transitions from its built-in starting point. A separate path verified the selected root and later headers. The original seven checkpoints and all four block–receipt pairings matched. |
| [Refusals](reference-rotation/mixed-controls.json) | A removed period, different committee, changed bytes, missing file or wrong outside pin stopped verification. A real signature from a different period failed Geth verification even after updating the inventory fingerprint. |
| [With the original link absent](reference-rotation/mixed-repair.json) | Starting again with only 11 fresh supplement files, another source's missing history proof restored the checked link. A [split read](reference-rotation/mixed-repaired-receipts.json) verified 152 transactions with only one surviving block body and the receipts from another store. |

Both collections were run by one operator. Endpoint names cannot prove separate infrastructure, independent checkpoint selection, custody or community acceptance. The signed observations are historical. The unchanged original reader accepts its 35 locked file hashes by default. The new opt-in selector requires its own outside fingerprint, the same sequence of 339 committee identities, complete ordering and all ordinary signature checks. It cannot promote a directory by reading a status file. This is a Sepolia control and does not recover a real funded CAW username.

## Reproduce the observations

Use the Linux environment in [the seven-point example](GAP.md). Work from `release/sepolia/replay/corroborate`. Keep source files outside the repository. Use a new private destination for each assembly. Two commands make public requests. The other commands work offline.

```bash
set -euo pipefail
umask 077
work=$(mktemp -d)
node second-source.mjs --online "$work/secondary" > "$work/availability.json"
# Review the missing periods before explicitly choosing the other operator.
node second-source.mjs --supply "$work/secondary" "$work/extra" > "$work/supplement.json"
node stitch.mjs --assemble "$work/secondary" "$work/extra" "$work/joined" > "$work/plan.json"
# Optional control with all 35 original files available separately
# node stitch.mjs --locked "$original"
node --test --test-concurrency=1 *.test.mjs
```

The first command resumes retained files and only contacts the source for absent batches. A retained partial response stays unchanged. Use a new directory to sample a different response. The supply step requests only the batches containing gaps. A corrupted, repeated, reordered or out-of-range item fails. A refused HTTP request, malformed input or mismatching supplement cannot silently substitute another archive. The second service can return a different valid object during a later run. If the original locked bytes no longer match, stop and obtain a retained copy.

For the measured input the external inventory digest was `944d70645e284ada28df22cd7feae829d9888707ebcb403d866ebaa9f36bd00a`. This covers hashes of the assembled files ordered with the bootstrap first. The original file list uses a different order. For a new run keep an independent record of the digest under separate custody. Verify the source of the starting root separately. Do not use the inventory as its own authorization.

```bash
pin=944d70645e284ada28df22cd7feae829d9888707ebcb403d866ebaa9f36bd00a
node stitch-controls.mjs "$work/joined" "$pin"
HISTORY="rotations-v1:$pin:$work/joined"
p1=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
p2=f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd
p3=2d21b236f3e171b4eddf4507dc90c17d5752535babf6c885e7714124816adcee
p4=fdb0a74263aa71c158542326f7993b5d4efa7c8ec3b01854a810779d7ad8d3f2
w3=1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b
w4=916e0884dcfe2d59c94b3f280fb437f683b968cca30f10c0b43e923f08e1a63f
p5=08a51e7267739d402b38f74c31cb6952f422613489696207b2482da4d03f6392
w5=2d59b6459cc99e599a772510d460a3063fbb932e8e01e38614304a702c65b8e8
chain=(source.json "$HISTORY" reference-lineage/checkpoint "$p1" reference-advance/next "$p2" reference-window/current "$p3")
end=reference-restart/fresh
last=reference-replacement/new
old=("${chain[@]}" "$w3" "$end" "$p4" "$w4" "$last" "$p5" "$w5")
p6=cae8da63f9988d22222efb901f387e9de2a129b19da3f59404b5291cb482387a
p7=d55bbb5e9f03d4678c27318aad4bbc77001e79cbcda36d007d327bd6c0f19fc7
w7=6f279260971665ee902c4995be87d988afb7aa8109280c15a54727395e365678
tail=(reference-gap/gap "$p6" reference-gap/paired "$p7" "$w7")
node bridge.mjs verify tenderly "${old[@]}" "${tail[@]}"
```

With these same arguments, follow [the missing-link reproduction](GAP.md#repair-the-public-example). To exercise the recovered file in the receipt check, change the last argument group before running [the offline receipt commands](GAP.md#verify-full-transaction-and-receipt-sets).

```bash
tail=("$scratch/repaired/gap" "$p6" reference-gap/paired "$p7" "$w7")
node settled.mjs --join "$digest" "$scratch/body" "$scratch/receipts" verify tenderly "${old[@]}" "${tail[@]}"
```

Share only a revision, tools, availability and missing periods, independent starting-root provenance, fingerprints and the first refusal or final height. Archive responses and access details can remain private.
