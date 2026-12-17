# Checking the ledger at the same recorded second

**Question.** Did the 15,527-second gap in the [initial comparison](README.md) explain why some positive quantities lacked a complete matching profile? The pattern persisted in all three new pairs. None of the populated names or holders disagreed. We saw missing fields. We did not infer who could spend or why a field was empty.

These are read-only controls on the GilgameshCaw test deployments. No Community.CAW test account is on either of these public ledgers. The measured result is **not** independent custody of a funded Community.CAW history.

| Ethereum Sepolia | Base Sepolia | Time difference | Scope |
| --- | --- | --- | --- |
| [12,353,429](matched-results/report1.json) | 72,770,916 | 0 s | Ethereum hash linked to the [fifth retained checkpoint](../corroborate/REPLACEMENT.md) under its original starting assumptions |
| [12,353,522](matched-results/report2.json) | 72,776,736 | 0 s | Supplemental candidate observations selected before finality |
| [12,353,526](matched-results/report3.json) | 72,777,096 | 0 s | Supplemental candidate observations selected before finality |

Each comparison starts with all 77 Ethereum profile IDs. The JavaScript reader and Geth recompute the headers, including the preceding Base header. The latter must be linked to the selected block and strictly earlier than the chosen second. For each of two Ethereum proof sets combined with the same Base set, both readers check 22 batches containing 468 requested storage words. The checked key/value digest agreed across all three pairs. The digest differs from the initial comparison. Two Base share values changed between the old and new observations.

* 74 Base entries had positive calculated quantities. 60 of those had both the same name and the same holder as on Ethereum.
* Among positive entries, 14 had no mirror name. One of those also had no recorded holder. These counts overlap. Across all 77 entries, 17 names and four holders were absent.
* The Ethereum ledger yielded no positive quantities on that ID range. This observation says nothing about unrelated holdings or other contracts.
* The reviewed [ledger source](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/solidity/contracts/CawProfileLedger.sol#L68-L78) discusses an unsynced mirror. The [name update](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/solidity/contracts/CawProfileLedger.sol#L431-L447) is conditional. This source context cannot establish the cause or prove which build was deployed.

Matching timestamps do not authenticate simultaneous ownership, a message path or Base finality. The [selected hashes](samples.mjs) are inputs. Ethereum responses came from PublicNode and Tenderly using [block hash selection](https://eips.ethereum.org/EIPS/eip-1898). Base headers came from the [public test endpoint](https://docs.base.org/base-chain/quickstart/connecting-to-base) and PublicNode. Only the former supplied usable storage proofs. The latter declined historical requests with a window error. We normalized larger verified Base replies into batches of up to 20 keys, retaining and checking the account path each time. Batch counts describe verification units, not the number of requests sent. Source count alone does not imply different administration.

## Repeat or report the first unavailable record

Use Node 24 and the pinned Go modules. Point four distinct operator-controlled, read-only loopback ports at two Ethereum sources, a Base proof source and a second Base header source, in that order. Slow archive calls may require staging the exact responses on those ports before running the bounded reader. Protect retained data. Never change a selected block or substitute a balance call to complete a sample.

```sh
r=release/sepolia/replay
x=$r/ledger-control
out=$(mktemp -d)
export GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(cd "$r/geth" && go build -mod=readonly -o "$out/paths" ../ledger-control/proofs.go)
for n in 1 2 3
do
  node "$x/matched.mjs" --online "$n" "$out/$n" "$out/paths" \
    http://127.0.0.1:8501 http://127.0.0.1:8502 http://127.0.0.1:8503 http://127.0.0.1:8504
done
# Disconnect. Ignore any cached completion report. Recompute all inputs.
for n in 1 2 3
do
  node "$x/matched.mjs" verify "$n" "$out/$n" "$out/paths" > "$out/check$n.json" &&
    cmp "$out/check$n.json" "$x/matched-results/report$n.json" || exit 1
done
node "$x/matched.test-run.mjs" 1 "$out/1" "$out/replay" "$out/paths"
node "$x/loss.mjs" "$out" "$out/paths" > "$out/loss.json" &&
  cmp "$out/loss.json" "$x/matched-results/loss.json"
```

## Reconstructing a missing proof

In [the local loss test](matched-results/loss.json) we removed storage paths from five batches covering 214 requests, including repeated keys across readers. We kept the original account paths. A later block may supply storage paths only when both account proofs succeed against their own roots, both program hashes match, and the complete contract storage commitment is unchanged. [The repair function](restore.mjs) verifies the rebuilt response against the original root again. A complete proof copied over from another block is refused. This cannot recover a missing target account path or certify an unknown state root.

Eleven JavaScript and seven direct Geth refusal cases cover missing proofs, changed headers, the wrong block selection, incorrect storage and unrelated paths. The collector also refused a duplicate source, existing destination and wrong network. The original [historical control](observed.json) still requires its original hashes. Share only aggregate results. If an archive no longer has the required proofs, record **INCOMPLETE** with the network, height and missing method.
