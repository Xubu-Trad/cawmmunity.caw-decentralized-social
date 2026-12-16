# Recover both funded usernames from the same block range

This is a **local Cancun experiment** continuing [the return-by-name review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88). Its chain ID also occurs on Sepolia. The reader requires a different, fixed test genesis and clock. Never use this reader as a public-network verifier.

The earlier rehearsal recorded calls for one name. Here an archive receives just a block hash, transaction hashes and four contract addresses derived from creation receipts. No username, event query, storage position, application database, builder service or prior account answer is used by the range reader. The same data reconstructs every name in the trial. This does not restore authority to sign.

## Reproduce without an archive

Use the locked Go toolchain and module under [geth](../geth). The tests run offline with a populated module cache. They cover touched zero values, branch rounding, registration IDs, publication bodies and ownership at publication time.

```sh
r=release/sepolia/replay
d="$r/block-range"
out=$(mktemp -d)
export GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(
  cd "$r/geth" &&
  go test -mod=readonly ../block-range/recover.go ../block-range/recover_test.go &&
  go build -mod=readonly -o "$out/check" ../block-range/recover.go
)
```

## Reproduce with retained history

Use Node 24.20.0. Choose the two trusted tips **outside** the archive. For this bounded trial they are the pre-exit block 97 and post-exit block 170. Anchor selection is an operator responsibility. An answer supplied only by the archive does not establish trust. Substitute your own already-retained, read-only archive on 127.0.0.1. It must serve historical raw transactions, receipts and canonical hash-pinned account proofs. No live transaction, secret, key or wallet is needed.

```sh
node "$d/collect.mjs" --archive "$ARCHIVE" 97 "$EARLY" "$out/early.json"
node "$d/collect.mjs" --archive "$ARCHIVE" 170 "$LATE" "$out/late.json"
# Disconnect the source. Only the inert packets, separate anchors and lock remain.
"$out/check" 97 "$EARLY" "$r/../funded-build.json" < "$out/early.json"
"$out/check" 170 "$LATE" "$r/../funded-build.json" daybreak < "$out/late.json"
node "$d/standby-test.mjs" "$out/check" "$out/early.json" "$out/late.json" --fresh "$EARLY" "$LATE"
```

Alternatively, replace `--archive "$ARCHIVE"` with `--import "$SAVED_RESPONSES"` for each corresponding raw RPC-pair file from a retained #88 rehearsal. This removes calls, storage keys and storage proofs, and projects only the block-range inputs. It is **derived evidence**. An independent live service has not been demonstrated by this projection. Do not commit raw signed trial transactions. A reviewer needs retained history to run the full test. The summary alone cannot reproduce it.

The standby test copies one packet into an otherwise empty folder and starts a local, read-only process with Node file access restricted to that folder. It cannot answer a name lookup. The test refuses a missing body, a slot request or a call, then collects from the full range. It shuts down the source, checks loss of access and removes the temporary archive before opening either name with a separate Go process. It requires the same block 97 in both runs. With independently supplied pins, the report compares the stable amounts, names, posts, transfer and epochs instead of demanding identical trial addresses. Omit the final three arguments **only** to check the example's exact tips and digests in [reference.json](reference.json).

## What is proved within this trial

* The supplied end hash commits to the full parent chain back to the fixed genesis. The replay checks raw transaction hashes, origins, creation order, constructor dependencies, locked creation and runtime bytecode, transaction and receipt tries, log bytes, and gas. Reverts stay in the count.
* Creation starts from empty application storage. The reader reconstructs the names from direct registration calldata and mint logs. It joins transfers and ownership epochs to the registry, verifies each post's sequence, identifier, historical writer and body against its log and stored authorship, then checks every name's staker path, credit and earnings. Pending rewards are included once. Lifetime receipts are not a second spendable balance.
* The pinned local Anvil capture commits touched zero-valued storage words. Ethereum's canonical storage trie excludes them. A Geth opcode trace supplies the complete set of touched slots. The reader constructs both tries deterministically, checks the zero-omitting root against Geth's own trie, and requires the touched-slot root against the account proof in this local header. There is no fallback to a different encoding on mismatch.
* Each of four account proofs must match the independently replayed storage commitment, runtime hash, nonce and native balance. The four contracts and the creation-only profile are fixed. The local reader gives senders synthetic ETH gas headroom. It does **not** verify the entire world state, historical sender balances, arbitrary contracts, network consensus or independently implement the wallet's signature algorithm. No registration, transfer or withdrawal is sent.

## Retained result

| End | Transactions | Reverts | Test CAW credit | Stake | In custody | Wallet tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 97 | 25 | 2 | 144,800 | 200 | 145,000 | 0 |
| 170 | 29 | 2 | 0 | 0 | 0 | 111,000 |

The ranges overlap. The longer one includes the first. Nightjar was registered at 7, daybreak at 13 and nightjar transferred at 20. Nightjar's posts at 17 and 25 have different historical writers. Daybreak's 5,000 pending reward at 97 is included in its 33,900 credit. The last state has zero pool credit and stake and retains the three public posts.

The [standby result](standby-result.json) records read counts, rejected controls and digests. The local test used retained records from the original trial. A separate process is not a separately operated archive. Independent public custody, a real funded public deployment, global availability, access recovery and public acceptance remain open. F02 remains open. Do not substitute the [Sepolia checkpoint check](../corroborate) for a trusted anchor for this local trial.
