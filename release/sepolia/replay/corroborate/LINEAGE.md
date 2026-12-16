# From independent finality checks to the two recovered receipt sets

The [earlier account check](HEIGHT.md) recovered four public account records by height. This experiment takes the same question to the two Sepolia blocks in the [archive review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96). Can an operator bind a historical recovery to a recent finalized block, without asking the archive to choose the checkpoint or supply the receipt answers?

## What was checked

The observation at **17:50:51 UTC on 16 December 2026** reached finalized slot **11,809,088**, root `0x39625554584d2cbfdfbdb6a8cf8e19c39a245e610cc54df0d9c197d10822129a`. There were 456 participating validators. The JavaScript reader checked the caller's ancestry policy, and Geth checked 339 sync committee transitions from its own client root. See [the separate starting point](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7733948123) before deciding whether that earlier publication is suitable for a new check.

The proven execution parent at **12,350,899** led through 12,342,708 and 12,334,517. At each step both readers checked the header hash and the history contract's account, code hash and storage proofs. JavaScript used the RPC responses. [The independent Geth walk](lineage.go) got RLP headers and raw trie nodes, with no purported slot values. Both derived the same ten headers. The path uses the [history contract described in EIP-2935](https://eips.ethereum.org/EIPS/eip-2935). It takes at most four history windows and refuses gaps or a missing proof.

* For each example we check the parent, the block itself, its successor and the successor's child. These bind the before and after state roots and the recorded beacon commitment. The targets are selected by height. Neither historical block hash is used to find the evidence.
* We also check the two allowed donor heights, 12,333,074 and 12,333,097. When replaying, we read the donor bytes and derive the missing branch again. The chosen donor header must match the independently proven hash and the derived proof must match the assembled record and earlier state.
* [Linked replay](linked-replay.mjs) reopens the witness and replays the local archive before comparing the signed history, header commitments, ordered transaction and receipt roots, block gas and counts. It takes no earlier results, application database, provider receipt responses or observer checkout.

## Recovered receipts

| Sepolia block | Receipts | Successful | Reverted | Logs | Block gas | Ordered receipt digest (SHA-256) |
|---|---:|---:|---:|---:|---:|---|
| 12,332,195 | 105 | 101 | 4 | 285 | 44160390 | `7999b7ba5ddf5ec2dfd6498066ae2822de094a6a8291e615b5cf9f4aeaff5af4` |
| 12,333,044 | 117 | 114 | 3 | 343 | 18720599 | `cb6383edc94c1e7c419d775cc64f9673ba4d8ab838c1135912a17bd13b943423` |

The totals are 222, 215, 7 and 628 respectively. These are the same historical receipts recovered in the ordinary reader. They are counted once. We refused [45 history changes](reference-lineage/changes.json) after verifying the file fingerprints. The [integrated result and 37 additional refusal checks](reference-lineage/linked.json) cover the handoff between the finality proof, reconstructed branch and execution readers.

The receiver also ran the two-block observer and [all 24 deletion subsets](reference-lineage/subsets.json) after [WD-27's report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7778197677). All three engines agreed. Mask 7 completed on the first block. Masks 15 and 7 completed on the second with identical ordered receipts. Omitting the extra a3 path did not affect this second execution. Keep the standard acquisition plan unchanged. The result is for our explicitly pinned reference binary. Another build still needs its own review and run.

## Reproduce the read-only run

Use the pinned Linux toolchain, history and independent code checkout described in the [receiver setup](../archive-recovery/README.md#prepare-a-receiver). In a new output folder, follow the receiver steps through `--batch-inputs` using the two retained batches. For this exact example choose donor 12333074. The other allowed donor is a different input. Verify the authority of the starting root and both digests independently. The values printed here are solely for reproducing the recorded sample.

```sh
r=release/sepolia/replay
c="$r/corroborate"
sample="$c/reference-lineage"
history="$out/prepared/periods"
root=0x48a89c9ea7ba19de2931797974cf8722344ab231c0edada278b108ef74125478
pin=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
packet=98e46ad7ef75e3ede9f2b3cf691a4d785585ab8de1dbafa24cee6ed306bec0cf
node "$c/lineage.mjs" verify "$c/source.json" "$history" "$sample/checkpoint" "$pin" "$sample/publicnode-panda.json" "$packet" > "$out/path.json"
diff -u "$sample/headers.json" "$out/path.json"
node "$c/lineage-cases.mjs" "$c/source.json" "$history" "$sample/checkpoint" "$pin" "$sample/publicnode-panda.json" "$packet" > "$out/changes.json"
diff -u "$sample/changes.json" "$out/changes.json"
node "$c/linked-replay.mjs" --controls "$c/source.json" "$history" "$sample/checkpoint" "$pin" "$sample/publicnode-panda.json" "$packet" "$root" "$out/received" "$out/prepared/assembled" > "$out/linked.json"
diff -u "$sample/linked.json" "$out/linked.json"
```

For a fresh observation, choose an independent current root and follow [the checkpoint procedure](README.md#new-observation). Record the new `PIN` separately. The following historical header acquisition uses two published read-only RPC sources. Their ability to serve older proofs varies.

```sh
node "$c/lineage.mjs" --online "$CHOICE" "$history" "$out/new" "$PIN" "$out/path-packet.json" publicnode panda > "$out/observed.json"
```

Collecting requires a tip less than one hour old. For verification on the other machine replace the policy, witness location, packet path and both fingerprints in the offline commands. The offline result always describes history. Reacquire independently if the observation is stale. An archive and an accompanying digest do not authenticate each other.

## Limits

The [recorded observation](reference-lineage/observation.json) was recent at collection only. The signature checks depend on a trusted starting point and the observation time. Agreement does not authenticate historical TLS traffic offline or establish that every service has independent ownership. Authenticating the neighbor's header does not replay that block. The example uses two batches from the same archive publisher. It establishes no public funded CAW account, wallet access, permission to sign, control over a domain or public launch.
