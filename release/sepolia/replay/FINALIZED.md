# Re-execute a finalized Sepolia block and verify a receipt

The reader starts with a beacon root you trust separately. It verifies the path to a signed finalized header, executes one full block locally from a witnessed parent state and compares every receipt with the result. The optional transaction hash selects the locally computed receipt **after** the entire block passes. The execution process has no RPC calls. No account, keys, signing or broadcast are involved.

## What we measured

Two live runs used the same starting root and the persistent observer. Between runs the observer reopened generation 4 and advanced to 5. Both updates had 495 of 512 committee participants. These blocks are separate samples with different parents. We did not replay the intervening blocks.

| Finalized slot | Execution block | Transactions | Status 1 | Status 0 | Logs |
| --- | --- | ---: | ---: | ---: | ---: |
| 11,789,248 | [12,332,195](https://sepolia.etherscan.io/block/12332195) | 105 | 101 | 4 | 285 |
| 11,789,312 | [12,332,258](https://sepolia.etherscan.io/block/12332258) | 123 | 96 | 27 | 484 |

Both matched the authenticated transaction, receipt and post-state roots. The first block includes a [successful transaction](https://sepolia.etherscan.io/tx/0x8fb2d522842ac266882d5c2928ef05fafe9679f21158c8cfc27a9f588309b430) at index 0 and a [failed transaction](https://sepolia.etherscan.io/tx/0xfeddbed75e044d67f39d8bdb6e3b29152642aee2a0030db831fdbde28b4aa66b) at index 82. A verified status of zero establishes failure. It does not identify the reason. The summary counts all status-zero receipts in `Reverted`.

| Digest | Block 12,332,195 | Block 12,332,258 |
| --- | --- | --- |
| Execution | `0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5` | `0x80c0ca6893055867d7e8ea93bbfe77f2c52514ea7e6de843ddc0011381a6b6ed` |
| State | `0xd045337c7a3924d2bcac1829ffb32a67fa6e44894b17b0188e3cec142ad24170` | `0x78725c902f3e58f5d00713b3bbc768fd0222ae7d6e9de53addb7a599992f6ec5` |
| Transactions | `0x5056144c5cb7f590917c06ef8e6234d5541be7eee0d581f9e3940eedf644d9a3` | `0x8fcfef78adb86323ba97f8db6b4aa412df4c1b819ef8da8a31faea570d45fc2f` |
| Receipts | `0x5608cf435c531a6a2fea1a5253702688c91f2d254cc9539ab638c25bcc7d04d1` | `0xefa5bdb01409f531f2c67f0b2f55bfc3e5504118486d8558f519f28b111268bf` |

## Reproduce the first block

Use Linux, Node 24.20.0 and Go 1.27.5 with the locked [go-ethereum dependency](geth/go.mod). Run from the repository root. The example root is a historical assumption, unsuitable as an automatic trust source for a new user. The first command that runs the replay requests public block data. It needs an unused directory name and access to a provider that retains this execution witness.

```sh
npm ci --prefix integration/local-console --ignore-scripts
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local
r=release/sepolia/replay
(cd "$r/geth" && go mod download && go mod verify)
anchor=0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990
ok=0x8fb2d522842ac266882d5c2928ef05fafe9679f21158c8cfc27a9f588309b430
failed=0xfeddbed75e044d67f39d8bdb6e3b29152642aee2a0030db831fdbde28b4aa66b
export CAW_CAPTURE="$(mktemp -d)/block"
node "$r/replay-finalized.mjs" example "$CAW_CAPTURE" "$anchor" "$ok"
node "$r/replay-finalized.mjs" verify "$CAW_CAPTURE" "$anchor" "$failed"
node --test "$r/replay-finalized.test.mjs"
(cd "$r/geth" && go test -count=1 -v -mod=readonly .)
```

The first run combines the recorded [bootstrap](../observer/previous-period.json), [rotation](../observer/rotation.json) and [tip](sepolia-tip.json). The second rechecks the saved evidence offline. Both use the recorded time and report `historical: true`. Keep all four files together. An absent transaction must return nonzero with no receipt. Setting `CAW_CAPTURE` is essential for the fixture tests. Review the test output for skips. The cases include both statuses, an absent hash, corrupted labels, altered receipt and log fields, missing witness data, and broken finality links.

## Use a fresh checkpoint

Follow the [root selection instructions](../observer/ROTATION.md). Set BEACON_ROOT, BEACON_SLOT and CHILD_EXECUTION_NUMBER independently. Keep the checkpoint database under your own control. For an existing database reuse the matching root and omit initialization.

```sh
scratch=$(mktemp -d)
db="$scratch/observer.db"
node release/sepolia/observer/follow.mjs init "$db" "$BEACON_ROOT" "$BEACON_SLOT" "$CHILD_EXECUTION_NUMBER"
node release/sepolia/observer/follow.mjs once "$db" "$BEACON_ROOT"
node release/sepolia/replay/replay-finalized.mjs live "$scratch/block" "$BEACON_ROOT" "$db"
```

Live mode revalidates freshness before acquisition and after replay. It supports at most two committee transitions from the selected root. For an older store use a newly corroborated starting checkpoint. To select a transaction later, run `verify DIRECTORY ROOT TX_HASH` with the saved directory. Offline verification proves the relationship at the recorded time. The time in an exported file cannot establish current freshness.

## Evidence and limits

* PublicNode supplies the body and receipts by authenticated hash. ethPandaOps supplies the execution witness by block number. Providers see the requests and IP address. A missing or pruned witness, unsupported block, timeout or partial capture gives no verified result. The large inputs are fetched on demand. Keep a copy if you need reproducibility after pruning.
* The [driver](replay-finalized.mjs) checks the committee chain and execution header. The [Go component](geth/main.go) alone assumes its supplied execution hash. It reconstructs canonical signed transaction bytes, checks Keccak, sender, chain and positions, and rebuilds the transaction, withdrawal and receipt tries. It follows header hashes back to the witness parent, hashes the supplied trie nodes and code into an ephemeral database, then runs the Sepolia state processor sequentially. Geth validates the resulting state, gas, bloom, requests and block access list. Each local consensus receipt must match the supplied encoding byte for byte. The selected receipt is produced locally. The tool only reports fields it derives, without treating arbitrary RPC metadata as consensus evidence.
* The bounded implementation supports nonempty Amsterdam blocks with protected Sepolia transactions, at most 4,096 transactions, gas limit up to 500 million, and 12/20/64 MiB body, receipt and witness limits respectively. Blob sidecars and historical data availability are outside scope. The last receipt's cumulative gas and the block gas total are checked separately under [Amsterdam gas accounting](https://eips.ethereum.org/EIPS/eip-8037).
* This is local re-execution from a parent committed by a finalized header, conditional on the starting root, consensus rules and the pinned Geth implementation. It supplies neither genesis validation nor a second operator's reproduction. These public transactions did not exercise a CAW deployment. The browser [review package](../browser/review.md) separately checks state proofs. Public wallet use, CAW deployment receipts, end-to-end account verification and independent review remain pending.
