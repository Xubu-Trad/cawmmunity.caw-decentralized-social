# Recover both funded usernames from the same block range

This is a **local Cancun experiment** continuing [the return-by-name review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88). Its chain ID also occurs on Sepolia. The reader requires a different, fixed test genesis and clock. Never use this reader as a public-network verifier.

The earlier rehearsal recorded calls for one name. Here an archive receives just a block hash, transaction hashes and four contract addresses derived from creation receipts. No username, event query, storage position, application database, builder service or prior account answer is used by the range reader. The same data reconstructs every name in the trial. This does not restore authority to sign.

If your archive supports ordinary numbered full blocks and end proofs, use [the standard JSON-RPC path](ORDINARY.md). It has a public Sepolia control that works without a retained funded trial, and a separate local funded check. Neither needs receipt lookup.

[Reconstruct the same names in a second execution engine](eels/README.md). The Python reader needs only the locked program metadata, range bytes, terminal proof nodes and an external end hash. Compare the 11 normalized views per history, then optionally open the separately withheld block 97 proof. Nine small tests can be run without any historical archive.

## Reproduce without an archive

Use the locked Go toolchain and module under [geth](../geth). Use Go 1.27.5. The tests run offline with a populated module cache. They cover touched zero values, branch rounding, registration IDs, publication bodies and ownership at publication time.

```sh
r=release/sepolia/replay
d="$r/block-range"
out=$(mktemp -d)
export GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(
  cd "$r/geth" &&
  go test -mod=readonly ../block-range/recover.go ../block-range/recover_test.go ../block-range/history_test.go &&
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
* Each of four account proofs must match the independently replayed storage commitment, runtime hash, nonce and native balance. The four contracts and the creation-only profile are fixed. The local reader gives senders synthetic ETH gas headroom. It does **not** verify the entire world state, historical sender balances, arbitrary contracts, network consensus or the authority to operate a wallet. A separate Go verifier checks historical authorizations as described below. No registration, transfer or withdrawal is sent.

## Retained result

| End | Transactions | Reverts | Test CAW credit | Stake | In custody | Wallet tokens |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 97 | 25 | 2 | 144,800 | 200 | 145,000 | 0 |
| 170 | 29 | 2 | 0 | 0 | 0 | 111,000 |

The ranges overlap. The longer one includes the first. Nightjar was registered at 7, daybreak at 13 and nightjar transferred at 20. Nightjar's posts at 17 and 25 have different historical writers. Daybreak's 5,000 pending reward at 97 is included in its 33,900 credit. The last state has zero pool credit and stake and retains the three public posts.

The [standby result](standby-result.json) records read counts, rejected controls and digests. The local test used retained records from the original trial. A separate process is not a separately operated archive. Independent public custody, a real funded public deployment, global availability, access recovery and public acceptance remain open. F02 remains open. Do not substitute the [Sepolia checkpoint check](../corroborate) for a trusted anchor for this local trial.

## Recover an older state from one later block anchor

The `--rlp` path needs one end hash selected separately, the committed build lock, a plain concatenated [Geth block stream](https://pkg.go.dev/github.com/ethereum/go-ethereum/core/types#Block.EncodeRLP) from block 1 through that end and the unique, unordered RLP account-trie nodes for the four contracts at the requested height. The reader derives each address locally. The auxiliary file is a sequence of encoded nodes, without names, paths, account values supplied separately, receipts, logs or a trusted intermediate hash. A block export by itself does not contain those trie nodes.

For this bounded fixture the end is 170. Verify the end hash independently. With the earlier setup commands and an already archived stream, run the following offline.

```sh
lock=release/sepolia/funded-build.json
"$out/check" --rlp 170 "$LATE" "$lock" 97 "$EARLY_NODES" nightjar < "$BLOCKS"
"$out/check" --rlp 170 "$LATE" "$lock" 170 "$LATE_NODES" daybreak < "$BLOCKS"
python3 -B "$d/rlp_trial.py" "$out/check" "$lock" "$BLOCKS" "$EARLY_NODES" "$LATE_NODES" "$LATE" > "$out/observed.json"
diff -u "$d/rlp-result.json" "$out/observed.json"
```

The reader checks each block's encoding, transaction trie and parent link through the trusted end, including the suffix after the requested height. It executes only the prefix. It derives the receipts and verifies the receipt root, total gas and bloom against the headers. It reconstructs the contract storage and binds the account fields, code and storage roots to the requested state root. A query for one name still checks all four contracts and reconstructs both names. Consumers should treat the report as containing the full trial.

### Recreate the exact inputs from the retained range

Only for fixture preparation, the following converter takes the previously collected ranges. It copies header and transaction bytes and takes the union of the proof nodes. It ignores all receipt fields and supplies no answer. Skip this conversion if an independent archive already holds these streams.

```sh
(
  cd "$r/geth" &&
  go build -mod=readonly -o "$out/convert" ../block-range/fixture/convert.go
)
BLOCKS="$out/full.rlp"
EARLY_NODES="$out/early.nodes"
LATE_NODES="$out/late.nodes"
"$out/convert" blocks < "$out/late.json" > "$BLOCKS"
"$out/convert" nodes < "$out/early.json" > "$EARLY_NODES"
"$out/convert" nodes < "$out/late.json" > "$LATE_NODES"
```

[The recorded trial](rlp-result.json) used a single 163,317-byte range and 9 nodes (1,419 bytes) at each height. With no stored receipts or lookups, both digests matched the retained account, post and balance results. The 23 refusal checks include a broken suffix when requesting the earlier state. This exercise uses local test history and the same restricted execution model as above. It establishes neither third-party custody nor Sepolia ancestry, general world-state validation or control of an account. The archived data is intentionally separate from this source directory.

## Check historical authority and account conservation independently

The reader verifies the already recorded ML-DSA-65 authorizations a second way using [Go's implementation](https://pkg.go.dev/crypto/mldsa). The signed bytes come from public transaction data. The reader reconstructs the expected message from the original deployment domain, contract set, network, call and time bounds. It binds the public credential to the constructor and the nonce to the successful call sequence. Name actions must agree with the owner and transfer epoch at the time of the call. A reverted transaction must leave the counter unchanged. The two reversions in this example were outside the funded wallet.

In parallel the reader follows token issuance and every movement from the logs, compares all known balances to actual storage after every transaction and reconciles deposits, withdrawals and unallocated tokens against the pool. It counts a transfer without a matching deposit separately. This is a check of a restricted local contract set with the pinned code and trial inputs. It neither accepts arbitrary tokens nor establishes the sender's ability to sign again.

The checks run on both input formats. Add `--checks` to display the summary. To reproduce the additional trial using the already retained range, use the same shell and locked tooling as above.

```sh
"$out/check" --checks --rlp 170 "$LATE" "$lock" 97 "$EARLY_NODES" < "$BLOCKS"
"$out/check" --checks --rlp 170 "$LATE" "$lock" 170 "$LATE_NODES" < "$BLOCKS"
export CAW_TEST_RLP="$BLOCKS" CAW_TEST_NODES="$LATE_NODES"
export CAW_TEST_END="$LATE" CAW_TEST_LOCK="$(realpath "$lock")"
(
  cd "$r/geth" &&
  go test -count=1 -v -mod=readonly ../block-range/recover.go \
    ../block-range/recover_test.go ../block-range/history_test.go
)
```

Use absolute paths for both data files. The additional example test skips if the retained input is absent. See [the bounded results](history-results.json) for counters and message digests. Neither the recorded signatures nor raw signed transactions belong in a public report.

At block 97 the reader had reconciled 25 transactions and 102 token balance checks. At block 170 the **inclusive** totals were 29 transactions and 125 balance checks. The wallet published at 25, unstaked at 98 and withdrew at 99. All three verified independently at ownership epoch two, with consecutive nonces 0, 1 and 2. Eleven changes to each authorization were rejected, covering the nonce, domain, four contract bindings, epoch, time, credential, signature and noncanonical encoding. No further operation type is established by these three example calls.

[Recover an earlier name state with only end proofs](TIP.md) if the old account proofs are missing and the two sources can be operated independently. Only the end has a direct state proof in that mode.
