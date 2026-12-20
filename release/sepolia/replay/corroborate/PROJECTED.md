# Can a second archive supply the historical account proofs?

The earlier [by-height exercise](HEIGHT.md) got the block path from two endpoints but every account proof came from ethPandaOps. We repeated it on 20 December 2026 with **ethPandaOps and Thirdweb**, starting from the [seven-observation Sepolia history](GAP.md). Each service was asked for the block path and all four account proofs. No single source supplied a trusted answer.

[Collection record](reference-pilot/account-resumed.json) · [All source combinations](reference-pilot/verified-accounts.json) · [Changed-input checks](reference-pilot/pilot-controls.json) · [Offline recovery with partial copies](HANDOVER.md)

## What the result measures

* At 12,373,674 the authenticated state root comes from a signed beacon observation and the verified parent block. The check also reproduces all 152 transaction associations and receipts. The earlier block is selected by **number**. Neither its historical hash nor its state root is a caller input.
* The historical path is 12,373,674 → 12,365,483 → 12,357,292 → 12,349,101 → 12,342,872. At each step the next hash must be present in a proved history slot under the current header. JavaScript and Geth both verify these steps. Both also verify the account proofs. Geth derives the expected account order from the proven nonce independently of the JavaScript projection.
* The four checks cover the public test payer and the three addresses predicted for the token, registration and funded-name contracts. There were four combinations of history and account sources at each height. [The reduced exercise](HANDOVER.md) kept the path from ethPandaOps and the account proofs from Thirdweb. It had no second copy of either piece.
* At both heights the public test account held 2.5 Sepolia ETH with nonce zero. None of the three predicted contract addresses existed.
* The block and account exercise never signs, broadcasts, deploys or loads a wallet. A match across two services does not establish distinct infrastructure. The observations cover two points in time. The test does not authorize use of a payer, prove current funding, replay every execution step or establish a deployed CAW account.

## Interrupted acquisition

The first attempt saved the earlier ethPandaOps packet. Thirdweb later returned HTTP 429 during a longer read. The run stopped. After the limit cleared we slowed requests and explicitly resumed. The new process rechecked the complete packet, fetched 24 RPC replies and reused two matching replies. The partial store keys each response by operation, arguments, checkpoint and source. A response from a different source or block cannot satisfy the request. Retrieved and retained data go through the same proof checks. A new operator should keep a failed directory for review. Never delete bad records to make a report appear complete.

## Reproduce

Use the Linux environment described in [the seven observations](GAP.md). In Bash, prepare `old`, `tail`, `copies` and the separately reviewed verifier `digest` as in that exercise. The [alternate committee input](ROTATIONS.md) is supported in place of the original locked set. Only collection and explicit resumption make network requests. A current chain head or a personal wallet is unnecessary.

```bash
# From release/sepolia/replay/corroborate
archive="$scratch/pilot"
node acquire-accounts.mjs --online "$archive" verify tenderly "${old[@]}" "${tail[@]}"
# After an interruption use the same path, only after observing service limits.
# node acquire-accounts.mjs --resume "$archive" verify tenderly "${old[@]}" "${tail[@]}"
node projected.mjs --all "$archive" --both "$digest" "$copies" verify tenderly "${old[@]}" "${tail[@]}"
paths="$scratch/paths"
accounts="$scratch/accounts"
node projected.mjs --split "$archive" "$paths" "$accounts" panda thirdweb
node projected-controls.mjs "$archive" "$paths" "$accounts"
node projected.mjs --pieces "$paths" "$accounts" --join "$digest" "$scratch/body" "$scratch/receipts" verify tenderly "${old[@]}" "${tail[@]}"
node --test --test-concurrency=1 *.test.mjs
```

`--split` copies files only. The two verify paths recompute the signed history in process. The 20 negative controls include changes to account order, target height, balance, intermediate hashes and history proofs. The control harness uses a fixed header and cannot certify finality. All 25 existing [by-height cases](HEIGHT.md#verify-the-retained-pair-offline) were also replayed against the original inputs.

### Release boundary

A funded username rehearsal still needs an independent operator with ordinary records retained when the builder was available, an independently authenticated recent starting point, an agreed execution model and review of the actual candidate. Preserve the [manifesto and Riddle Two review boundaries](../../../../docs/ROADMAP.md) and keep public signing and activation off.
