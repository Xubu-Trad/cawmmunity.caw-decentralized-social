# Read general numbered blocks with no name index

The new receiver asks the block source for full transaction objects by height. It does not need raw-transaction lookup, receipts, a contract address list, a username, a storage key, an application database or a saved balance. The second source opens account proofs at a single **numeric** height. An independently retained block hash and the verified header state root decide which fork is acceptable. A block number by itself never establishes that.

## Inputs and limits

The read methods are [eth_chainId and eth_getBlockByNumber](https://ethereum.org/en/developers/docs/apis/json-rpc/) and [eth_getProof](https://eips.ethereum.org/EIPS/eip-1186). For a remote archive, use a local read-only endpoint operated by or explicitly chosen by the reproducer. The funded reader accepts two different loopback origins. Reusing the same archive behind different ports cannot establish independent custody.

The [decoder](ordinary/decode.go) rebuilds the header and transaction tries from ordinary full blocks. It verifies the block labels, transaction positions and hashes, signed transaction origins, withdrawal commitments and parent sequence. It checks account trie membership and the returned nonce, balance, storage commitment and code hash. Extra and repeated proof nodes are refused. It emits the same RLP block stream and unordered set of trie nodes used by the [existing replay](TIP.md). The decoder alone makes no claims about a username.

The supported archive profile has a one MiB response bound per call, at most 4096 consecutive blocks and a bounded total input. The local replay further restricts the genesis, block schedule, transactions, bytecode and authorization scheme. There is no fallback to a provider-selected head, an application query or a synthetic expected answer.

## Build offline

Use the same pinned, previously provisioned module cache, Go 1.27.5, Node 24 and local-console dependencies as the other readers. Start at the repository root. Use a private temporary folder. Leave wallet credentials and keys out of this procedure.

```sh
r=release/sepolia/replay
d=$r/block-range
a=$r/corroborate
lock=release/sepolia/funded-build.json
out=$(mktemp -d)
export GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(
  cd "$r/geth" &&
  go build -mod=readonly -o "$out/check" ../block-range/recover.go &&
  go build -mod=readonly -o "$out/decode" ../block-range/ordinary/decode.go &&
  go build -mod=readonly -o "$out/serve" ../block-range/ordinary/testdata/serve.go
)
```

## Public Sepolia control with ordinary data

No retained CAW trial is necessary for this check. The [restart instructions](../corroborate/ADVANCE.md) describe how to obtain the 35 period files under `HISTORY`. Verify the trust inputs independently. The bundled fingerprints reproduce a historical observation and do not establish a new trust decision.

```sh
old=$a/reference-lineage/checkpoint
p1=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
new=$a/reference-advance/next
p2=f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd
h=a3efd415e3f5aca28c5623a651df2d6c613afc740674390d42c39b8fa74fa02a
node "$d/public-blocks.mjs" --online "$out/decode" publicnode panda \
  "$a/source.json" "$HISTORY" "$old" "$p1" "$new" "$p2" "$a/reference-advance/full.json" "$h"
```

The command checks both generations back to the original operator policy. It ties the selected execution parent to the new signed observation, verifies all ten historical headers, then requests only two full blocks by number from one public service and two account proofs from a second. The account under examination is the public block-history contract. Its code and storage roots are rechecked against the authenticated state. The command outputs digests and counts, never transaction payloads. There is no public funded CAW deployment in this experiment.

* [PublicNode blocks with ethPandaOps proofs](ordinary/results/publicnode-panda.json) reproduced 105 transactions in block 12,332,195 and 117 in block 12,333,044. No transaction receipt was requested.
* [Tenderly blocks with ethPandaOps proofs](ordinary/results/tenderly-panda.json) returned byte-identical block and account-node digests. Run the same command with `tenderly panda` for the two providers.
* Reversing the first pair stopped on block 12,332,195. PublicNode returned RPC −32000 for unavailable historical state. Tenderly separately returned −32603 for a height outside its proof window. Both could return blocks. An available block body does not guarantee an available state proof. No provider response was treated as proof of itself.

## Recover a retained local chain by name

Choose a **previously retained** local trial and its externally held terminal hash. Use its number-based archives and the same locked contracts. Never send a public Sepolia block to the local name reader.

```sh
node "$d/ordinary.mjs" "$out/check" "$out/decode" "$lock" \
  "$BLOCK_RPC" "$PROOF_RPC" 170 "$LATE" "$out/received"
# Stop both sources and disconnect the builder. Only now choose the name.
"$out/check" --checks --rewind 170 "$LATE" "$lock" 97 "$out/received/end.nodes" nightjar < "$out/received/blocks.rlp"
```

This uses the same [end-state replay and earlier projections](TIP.md) as the hash-based collector. Wait for a successful exit and `complete.json`. Keep raw historical transactions and detailed results private. No transaction is resubmitted. There is no recovery of authority to sign.

## Repeat the archive separation test

Provide an existing `RETAINED` folder containing only `blocks.rlp` and `end.nodes` from the [previous recovery](TIP.md), the separate tip hashes, and a **withheld** block 97 range JSON for the final comparison. The servers read disjoint inputs through pipes. One decodes ordinary RLP blocks. The other walks an unordered, partial trie-node collection at the end state, without a list of known accounts. It can open only paths for which the nodes exist. Neither server knows CAW names or receives the old database. The test stops and disconnects both before selecting either name.

```sh
node "$d/ordinary-test.mjs" "$out/check" "$out/decode" "$out/serve" "$lock" \
   "$RETAINED" "$LATE" "$WITHHELD_97" "$EARLY"
```

[Trial 1](ordinary/results/first.json) and [trial 2](ordinary/results/second.json) used distinct retained histories. Per trial, 170 numbered blocks, 29 transactions and four end proofs reproduced the original binary inputs byte for byte. Both names were recovered. The ownership epoch changed from 1 to 2 at block 20, preserving the original post. All derived account fields at block 97 matched the withheld proof-based comparison. The pool held 145,000 test CAW, covering 144,800 of credit and 200 staked. The final escrow was zero and the wallet held 111,000. Each run refused seven unavailable reads and twenty changed inputs.

The earlier account view is derived from complete replay, without an earlier proof as input. These local fixtures have synthetic native gas capacity. They do not establish a full Ethereum world state, independent custody, or possession of the current owner's key. The next external check needs an independently retained block and proof archive for the **same** supported funded trial, or a new compatible chain once deployment is separately authorized.

## Run the retained authorization tests

Supply a local trial's terminal record. Match the independently retained end hash before using its contents. The same five tests passed on both retained trials, including three historical authorization verifications and 33 changed bindings in each trial. Without the input the fifth test explicitly skips.

```sh
export CAW_TEST_RLP="$RETAINED/blocks.rlp" CAW_TEST_NODES="$RETAINED/end.nodes"
export CAW_TEST_END="$LATE" CAW_TEST_LOCK="$PWD/$lock"
(
  cd "$r/geth" &&
  go test -count=1 -v -mod=readonly ../block-range/recover.go ../block-range/recover_test.go ../block-range/history_test.go
)
```
