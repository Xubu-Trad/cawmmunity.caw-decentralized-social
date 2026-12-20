# Recover a missed window and check every receipt

On 20 December 2026, two readers followed seven Sepolia observations through a gap of 21,696 slots, then agreed on the receipts for block **12,373,674**. The sample establishes historical continuity **relative to a selected starting root**. It gives no authority to launch, sign, or move assets. No funded CAW contract is deployed by this exercise.

## What happened

1. Five retained observations end at slot 11,811,872. The first root is the one [WD-27 previously reported](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7733948123). An operator still needs independent evidence for the full root and its recency. The second verification implementation begins at the checkpoint embedded in Geth at slot 9,032,384.
2. After the outage, point six used ethPandaOps for the long link. The signed head at 11,833,568 included 479 participants, with three committee changes from the prior observation. The history proofs step back through blocks 12,373,644 → 12,365,453 → 12,357,262 → 12,353,431. This single execution source can establish an intermediate result only. Two other services could not supply the entire route in the earlier attempts.
3. Point seven at 11,833,600 bound the previous signed beacon root and its child to the later state. PublicNode and Tenderly supplied four storage proofs. Both implementations checked them. The [record at collection](reference-gap/current.json) was under the one-hour age limit then. It is a historical example now. Source diversity does not prove different operators.
4. We removed the long history file from a working copy. [A separate retained proof](reference-gap/restored7.json) and [a fresh Thirdweb request](reference-gap/restored-online7.json) each restored the original 98,489 bytes and verified all seven observations. The first attempt used the wrong field order for the first header and was rejected. The converter now uses fixed field lists for the two header layouts. It requires the original link digest, outside checkpoint fingerprints and inner proof checks. A results file cannot authorize a repair.
5. Block and receipt archives were acquired separately by the verified parent hash. [All four pairings](reference-gap/from-live.json) and a [split offline copy](reference-gap/from-split.json) agreed on 152 transactions, 151 successes, one on-chain revert and 526 logs. Header gas used and final cumulative receipt gas are retained as separate values. Transaction objects arrived with different key orders in the two captures. Geth recovered and verified transaction associations and roots, and JavaScript independently verified the receipt trie and header. This does not execute the block or establish a user's balance.
6. [Fourteen changed-input checks](reference-gap/body-controls.json) rejected omissions, reordered receipts, changes to sender, hash or status and disagreements between the readers. Two more checks rejected missing and different executable fingerprints before that binary could run. These controls use a fixed header to exercise the transaction reader. They cannot establish finality themselves.

## Reproduce the historical result

Use Bash on Linux with the [operator dependencies](../operator/README.md), the reviewed checkout, Node 24.13 or compatible, Go 1.27.5, locked module cache and an ordinary private working directory. Use a full absolute path to the 35 historical inputs from [the public period reader](README.md#reproduce-offline). The list below is for comparison. For an actual recovery keep the chosen root, custody records, fingerprints and toolchain separately from your evidence providers. A checksum in the same download only detects accidental changes.

```bash
set -euo pipefail
umask 077
cd release/sepolia/replay/corroborate
scratch=$(mktemp -d)
: "${HISTORY:?absolute path to retained historical inputs}"
(cd reference-gap && sha256sum -c --quiet SHA256SUMS)
node --test --test-concurrency=1 *.test.mjs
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

`verify` rechecks prior records. `current` additionally enforces time and will refuse an expired pair. To acquire a new pair, choose the sources explicitly. Use fresh output directories. The fixed example assumes the same five-point prefix and the supported committee range. Never adjust a clock or loosen an ancestry or age check to make a capture pass.

```bash
node bridge.mjs --gap panda "$scratch/six" "${old[@]}"
# Check the intermediate record separately. Supply its actual external fingerprint.
: "${newSix:?review the new sixth observation first}"
node bridge.mjs --follow tenderly "$scratch/seven" "${old[@]}" "$scratch/six" "$newSix"
```

## Repair the public example

Keep the source copy unchanged. The command requires the link to be absent. A partial directory without the completed verification remains incomplete.

```bash
in="$scratch/missing"
mkdir -p "$in/checkpoint/pki"
for f in choice.json checkpoint/witness.json checkpoint/pki/external.json checkpoint/pki/receipt.json
do
  cp "reference-gap/gap/$f" "$in/$f"
done
alt=e0e5b489e0d5556b4b63972573e438c0698b91c76a133e278d01be7f45009085
repair=(verify tenderly "${old[@]}" "$in" "$p6" reference-gap/paired "$p7" "$w7")
node restore-link.mjs --offline "$scratch/repaired" reference-gap/thirdweb.json "$alt" "${repair[@]}"
# Optional network run, only if Thirdweb retains the required proofs
node restore-link.mjs --fetch "$scratch/fromNetwork" "${repair[@]}"
```

## Verify full transaction and receipt sets

Only the first reader invocation below needs network access. Hash the selected Go verifier separately first. Our Linux amd64 verifier was `4b02a7f0ea3d5ea733e3142dce7c5060207618858472cdf945f364bde7821aa6`. Compiler or source changes require a fresh review. Do not accept a digest supplied by a response packet.

```bash
export CGO_ENABLED=0 GOFLAGS='' GOPROXY=off GOSUMDB=off GOWORK=off GOTOOLCHAIN=local
(cd ../geth && go build -buildvcs=false -mod=readonly -trimpath -o "$scratch/reader" ../independent/roots.go)
sha256sum "$scratch/reader"
# Only after reviewing the build, set digest to the approved SHA-256.
: "${digest:?set an approved verifier digest}"
copies="$scratch/copies"
node settled.mjs --fetch "$digest" "$copies" verify tenderly "${old[@]}" "${tail[@]}"
node settled.mjs --both "$digest" "$copies" verify tenderly "${old[@]}" "${tail[@]}"
node settled-controls.mjs "$copies" "$digest"
mkdir "$scratch/body" "$scratch/receipts"
cp "$copies/publicnode/block.json" "$scratch/body/"
cp "$copies/tenderly/receipts.json" "$scratch/receipts/"
node settled.mjs --join "$digest" "$scratch/body" "$scratch/receipts" verify tenderly "${old[@]}" "${tail[@]}"
```

Each replay checks the signed chain in process. All four combinations must agree in the two-copy case. A split read checks only the two supplied pieces. The bounded reader supports the demonstrated block shape, up to 512 transactions and 1 MiB per JSON record. An unavailable service, unsupported layout or exceeding a limit means incomplete. No transaction bodies or account data need to be posted in a reproduction report. Please report the source revision, tools, acquisition window, independent root provenance, height, root comparisons and first missing or rejected input.
