# Recover after an execution service stops answering

An observation of 17 December 2026 UTC exposed a practical problem. One call to the configured execution endpoint reported block 11,856,273 as finalized while two other services reported 12,353,399. We also observed HTTP 503 on historical reads. The original collection stopped. A URL or a chain ID does not guarantee the availability of a particular record. This observation describes those calls only.

With [the alternate command](replacement.mjs) the operator can select **which observation first uses a different source**. No proof, download, server error or folder selects a provider. The ordinary commands still require the original policy.

* For observations 1–4 we reopened all original records under their original choices. For 5 the operator kept the signed ancestor, network, three certificate pins, consensus source, archive, clock limits and signature checks. Only the execution transport changed from ethPandaOps to Tenderly.
* Starting at the selected ordinal, the additional history and beacon proofs use PublicNode and Tenderly. Both must supply [state proofs](https://eips.ethereum.org/EIPS/eip-1186) at the **same** [canonical block hash](https://eips.ethereum.org/EIPS/eip-1898). This route uses a new evidence schema. JavaScript and the separate Go reader require the selected source labels in order and verify the actual state and both history links. The names of providers do not prove who ran them.
* A changed route cannot silently pass under the old command. A missing proof, a changed pin or a failed observation gives an incomplete result. Supply the next folder separately. Do not use a failed directory as a checkpoint or edit an old record to change its URL.

## What happened

At 03:13:31 UTC, the [fifth observation](reference-replacement/received.json) covered [Sepolia block 12,353,429](https://eth-sepolia.blockscout.com/block/12353429). Signature slot 11,811,939 had 470 participants. The checkpoint at 11,811,872 connects to the signed point at 11,811,296. After disconnecting, a new process [reopened five witnesses and three proof windows](reference-replacement/reopened.json). All twelve account paths were checked. The [second reader refused 52 changed inputs](reference-replacement/negative.json), including an unselected provider configuration.

The first development attempt reached the account paths but a missing argument stopped the second reader. A new collection after correction supplied the results here. The reference is now historical. No change to the initial trust requirement, offline TLS claims, funded account release or signing status follows from this test. A person using the supplied pins is repeating the result under our starting assumptions.

## Repeat offline

Start in this directory with the same [35 checked files](RESTART.md), Node 24, locked Go dependencies and the existing observer packages. Set `HISTORY` to the location of those files. The fast tests can run without period history.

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
p5=08a51e7267739d402b38f74c31cb6952f422613489696207b2482da4d03f6392
w5=2d59b6459cc99e599a772510d460a3063fbb932e8e01e38614304a702c65b8e8
last=reference-replacement/new
node --test route.test.mjs retained.test.mjs
node replacement.mjs 5 retained-verify "${chain[@]}" "$w3" "$end" "$p4" "$w4" "$last" "$p5" "$w5"
node window-cases.mjs --tenderly-from 5 "$w5" "${chain[@]}" "$end" "$p4" "$last" "$p5"
~~~

Use `retained-current` only if the final observation is still less than an hour old. The offline modes never refresh proofs. A retrospective repeat of a recorded recent result should say `HISTORICAL_ONLY`.

For a new read-only observation, choose the policy, ordinal and retained pins separately. With a still-valid four-point prefix the command is `node replacement.mjs 5 --online "$CHOICE" "$HISTORY" "$NEW" "$BASE" "$P1" "$SECOND" "$P2" "$THIRD" "$P3" "$FOURTH" "$P4"`. The prefix must satisfy the existing period, adjacency, freshness and retention bounds. Keep both new fingerprints outside the recovery directory. The route supports at most five observations. There is no automatic fallback or indefinite checkpoint service.
