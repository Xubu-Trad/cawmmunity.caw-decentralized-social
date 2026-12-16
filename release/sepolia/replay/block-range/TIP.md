# Recover a transferred username using only the latest account proofs

A new receiver can pair a **general history of blocks and raw transactions** with a **separate proof source holding only the final contract state**. It need not ask for a username, an earlier balance, a storage key, a prior account result or any receipt. This is a local Cancun trial. Do not use a Sepolia checkpoint as the anchor for this chain.

Only five senders appeared in the retained transaction history. The original local launcher actually funded forty addresses. Its development genesis header alone cannot establish those allocations. The receiver still provides synthetic native gas capacity to historical transaction senders and verifies the four pinned contracts. Neither this test nor its offline results establish a complete world state, sender solvency, custody of a private key, or a funded public deployment.

## How the receiver works

1. Pin the end hash **independently**. Ask the first source for headers by hash and raw transactions by hash. Check the chain, transaction roots and creation transactions. Recover the four contract addresses from the creator and nonces using the locked bytecode. The `--plan` output contains only these addresses.
2. The second source receives four ordinary account-proof requests. Each uses the same canonical end hash and the empty storage list. The server never sees a name. The receiver verifies the complete trial, including all receipts, token conservation, recorded authorizations and the four terminal storage commitments. It writes `complete.json` last. Ignore a partial directory.
3. Shut down both sources. The reader now needs the raw blocks, the terminal nodes, the locked build and the separately held end hash. It reconstructs names by replaying from creation. At the requested height it freezes the name history. It still executes the rest of the range, checks all subsequent receipts and rechecks all four end proofs. A broken suffix cannot return an earlier answer.
4. `Verified` is always the terminal result in this mode. `Earlier.Derived` is a replay projection at the requested block, with zero contracts independently matched by a proof at that earlier height. `Earlier.EarlierAccountProof` and `Earlier.WorldStateProved` remain false. The optional name selects a historical match. The output still covers both accounts. Keep trial inputs and detailed reports private.

## Use two separately operated sources

Build the reader and converter in the pinned module. Use the exact [toolchain and build lock](README.md). Use trusted local executables and absolute paths. The two RPC endpoints are read-only loopback services. Their process or storage ownership must be established separately by the participating operators.

```sh
r=release/sepolia/replay
d="$r/block-range"
out=$(mktemp -d)
lock=release/sepolia/funded-build.json
export GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(
  cd "$r/geth" &&
  go build -mod=readonly -o "$out/check" ../block-range/recover.go &&
  go build -mod=readonly -o "$out/convert" ../block-range/fixture/convert.go
)
node "$d/tip.mjs" "$out/check" "$out/convert" "$lock" "$BLOCK_RPC" "$STATE_RPC" 170 "$LATE" "$out/received"
# Take the two sources offline. The original client and its database are unnecessary.
"$out/check" --checks --rewind 170 "$LATE" "$lock" 97 "$out/received/end.nodes" nightjar < "$out/received/blocks.rlp"
"$out/check" --checks --rewind 170 "$LATE" "$lock" 19 "$out/received/end.nodes" daybreak < "$out/received/blocks.rlp"
```

A receiver already holding ordinary block RLP can run `"$out/check" --plan 170 "$LATE" "$lock" < "$BLOCKS"` to discover the four addresses before collecting the terminal account nodes. The RLP alone cannot prove a state commitment. If the earlier proof is available, the original `--rlp` command in the [range guide](README.md) checks the earlier height directly.

## Reproduce the two-process experiment from retained trials

Provide a local late range and a withheld earlier range prepared per the [range guide](README.md). Keep anchors separately. Set `EARLY` to the older hash used only for comparison.

```sh
node "$d/tip-test.mjs" "$out/check" "$out/convert" "$lock" "$LATE_RANGE" "$LATE" "$EARLY_RANGE" "$EARLY"
```

The fixture splits the late range into separate restricted processes. One receives headers and raw transaction bytes without receipts. The other receives only the four end proofs, addresses and end hash. Neither process can read the other directory. We end each process and check it stopped responding. We query two names in the offline receiver. The early file is first opened after the new result exists. All application fields, including both name records, authors, receipt and transfer counts, earned and pending amounts and both storage representations must match. The separate comparison has four direct proof matches. The projection has zero.

| Observations per trial | Result |
|---|---|
| Block service | 170 blocks and 29 raw transactions |
| Proof service | Four proofs, all at 170 |
| Earlier views checked | 7, 13, 17, 19, 20, 25, 97, 98, 99, 169 |
| Block 97 | 144,800 credit and 200 staked, covered by 145,000 test CAW |
| Block 170 | Pool empty, 111,000 test CAW at the wallet |
| Refusals | Six unsupported reads and ten invalid recovery attempts |
| Differences from the separate block 97 proof | No application value differences |

[First observation](tip-results/first.json) and [second observation](tip-results/second.json) are two different retained chain histories, with distinct hashes and participants. The reports omit signed transaction bytes, credential material, account addresses, post text and local paths. These runs have overlapping history within each range. Do not add counts across heights. The two processes are a demonstration of data separation. Both sources in each trial ultimately came from the same operator. Independent retention and recovery on another operator's infrastructure remain open.
