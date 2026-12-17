# A standby without block receipts

Some archive operators serve [one receipt per transaction](https://ethereum.github.io/execution-apis/api/methods/eth_getTransactionReceipt/) but cannot return the receipts of a whole block at once. Prefix just that operator’s loopback URL with `tx+` in the existing [acquisition](ACQUIRE.md) or [resumption](RETENTION.md) command, for example `tx+http://127.0.0.1:8501`. Keep the externally acquired tip, role addresses and program binding the same. Do not send that local chain's identifiers to a public Sepolia node.

The adapter reads the standby’s own hash-only block and checks its height and header hash against the selected chain. It uses only that source’s own ordered lookup hints. A missing entry, mismatched position, oversized group or disagreement at the receipt root prevents accepting the set. The local adapter allows up to 128 hints per group and 4,096 lookups per source per run. There is no free-form transaction lookup.

**What was recovered.** After stopping the collector and the first source, the remaining source alone lacked part of the range. The reader kept 92 verified headers and four account paths, acquired the remaining 78 headers and made 25 single-receipt calls per history. Each 170-block read reproduced all eleven original account views, including the funded transfer at height 20. Both sources were then offline. Compare the [first](results/individual-first.json) and [second](results/individual-second.json) runs with the earlier [retention trial](RETENTION.md). The example uses invented data. The trials used retained data under the same operator. None proves outside custody, signing access, execution of raw transactions or an independently trusted starting point.

~~~bash
# Node 24, Linux, new private output directory
set -eu
umask 077
out=$(mktemp -d)
r=release/sepolia/replay
d=$r/block-range/logbook
node --test --test-concurrency=1 "$d"/../state/*.test.mjs "$d"/*.test.mjs
node "$d/shutdown.mjs" "$out/small" individual-example > "$out/small.json"
cmp "$out/small.json" "$d/results/individual-example.json"
# Optional, only with the original trial inputs described in RETENTION.md
# node "$d/shutdown.mjs" "$out/full" individual-trial "$TIP" "$BINDING" "$ROLES" \
#   "$BLOCKS" "$RECEIPTS" "$PROOFS"
~~~

## A different test using public data

At [Sepolia block 12,352,904](https://eth-sepolia.blockscout.com/block/12352904) two public services took alternating positions, 77 each. The JavaScript and Geth readers agreed on all 154 receipts, including 14 reverts and 426 logs. Five locally altered sets failed. The [record](public/individual.json) describes this historical block only. A receipt root commits to ordered receipt contents. It does **not** authenticate the hash labels used to locate them. Recovering that association requires the transaction body and its own checks. This public run measures neither CAW recovery nor current finality.

After preparing the [pinned Go reader](public/README.md), use a fresh directory for the fixed public query. Offline mode consumes the previously saved records without those services.

~~~bash
export GOMAXPROCS=2 GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(cd "$r/geth" && go build -mod=readonly -o "$out/receipts" ../block-range/logbook/public/check.go)
node "$d/public/individual.mjs" online "$out/split" "$out/receipts" > "$out/public.json"
cmp "$out/public.json" "$d/public/individual.json"
node "$d/public/individual.mjs" offline "$out/split" "$out/receipts" > "$out/reopened.json"
cmp "$out/public.json" "$out/reopened.json"
~~~

For a genuinely independent result, an operator needs an independently held matching history and tip before losing the builder. Share the exact revision, availability gaps and comparison result, keeping raw account data local. Report missing inputs as incomplete.
