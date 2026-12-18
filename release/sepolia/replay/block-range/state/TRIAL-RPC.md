# Refill the two older funded rehearsals from incomplete sources

**Local diagnostic only.** Two funded rehearsals used a local EVM that retained some zero slots in storage. The ordinary reader expects exclusion for an empty slot. The distinction matters when a replacement source supplies a proof instead of a whole storage table. Keep the [ordinary collector](REFILL.md) unchanged. Never retry an ordinary failure in trial mode.

## What was tested

In each run the first process physically lacks the registry table. The partial read refuses to print holdings. The repair request must equal the omitted request, including its two keys and its exact target block. Only after the first process exits does a second process start with the registry and reward tables. It supplies the two missing keys and any later reward paths. It receives no name, expected balance or interpretation of the slots. Neither source is running when a new process reconstructs the selected view from disk.

The [fixture](testdata/ordinary.go) uses go-ethereum to build tries from hashed storage and serves proofs on loopback. The [check](trial-rpc-check.mjs) restricts requests to `eth_getProof`, reverses reply order and runs both request strategies. The final result must match the whole-table reader on the selected account, pool, wallet nonce and wallet tokens. That includes the current owner, account credit, stake, earnings and escrow. The historical controls also check each input capture against earlier [execution comparisons](compare.mjs).

| Input | Points | Names per point | Matched offline reads |
| --- | --- | ---: | ---: |
| [Invented retained leaf](results/trial-rpc/invented.json) | 12 | 1 | 2 |
| [First rehearsal](results/trial-rpc/first.json) | 97, 170 | 2 | 8 |
| [Second rehearsal](results/trial-rpc/second.json) | 97, 170 | 2 | 8 |

The 16 historical checks cover eight distinct views twice. The counts in the two historical files happen to agree. The underlying inputs were checked against their own execution controls. Each incomplete set failed. The ordinary reader rejected both the raw retained-leaf answers and the tagged files. All successful diagnostics report **INCOMPLETE_HISTORY** with zero publications checked.

**Builder offline during collection. Separate custody NOT RUN.** The two processes use subsets of the same operator’s existing captures. The harness holds both input tables and controls. The tip is a local comparison value, without independent authentication. No external archive, complete node, public network, signing access or new deployment participated. These results cannot establish external availability or full recovery.

## Reproduce the public case

Use a private directory, Node 24.20.0 and Go 1.27.5 with the pinned modules already available. From the repository root on Linux run the following commands. The child services bind only to loopback. Keep temporary files private.

~~~sh
set -euC
umask 077
d=release/sepolia/replay/block-range
s="$d/state"
node --test --test-concurrency=1 "$s"/*.test.mjs "$d"/logbook/*.test.mjs
bin=$(mktemp -d)
(cd release/sepolia/replay/geth && GOPROXY=off GOWORK=off go build -mod=readonly -o "$bin/ordinary" ../block-range/state/testdata/ordinary.go)
node "$s/trial-rpc-check.mjs" "$bin/ordinary" example >"$bin/trial.json"
cmp "$bin/trial.json" "$s/results/trial-rpc/invented.json"
node "$s/refill-check.mjs" "$bin/ordinary" >"$bin/ordinary.json"
cmp "$bin/ordinary.json" "$s/results/refill/invented.json"
~~~

The 18 December run passed 130 tests and retained the previous ordinary collector output byte for byte. The [converter tests](trial-rpc.test.mjs) cover wrong roles and pins, changing keys, amounts and proof nodes, invalid response sets, and withholding output when even the last reply is damaged.

The two historical checks also need private inputs from the matching trial. With the binding text file, both complete state frames, raw headers, and full replay views already held privately, use the corresponding control. Substitute `second` in both paths for the second trial.

~~~sh
node "$s/trial-rpc-check.mjs" "$bin/ordinary" held-local-trial "$binding_file" "$before" "$after" "$headers_file" "$eels_views" "$d/eels/results/first.json" >"$bin/first.json"
cmp "$bin/first.json" "$s/results/trial-rpc/first.json"
~~~

## Convert one matching round offline

Keep the [selected role order](HOLDINGS.md), verified program binding, target and header chain fixed. Use a fresh directory with restrictive permissions. The short name goes in `choice` on standard input. A path request can still identify a person. Never publish raw proofs, names, account details or pins.

~~~sh
node "$s/plan.mjs" start "$point" "$end" "$tip" "$binding" roles.json headers.ndjson <choice >asked.ndjson
~~~

Obtain matching proof responses out of band. Preserve the entire request and error record privately. When only a subset succeeds, supply the original corresponding request lines and successful replies for that subset only. Never manufacture or edit an answer to fill a gap. Each file contains one JSON object per line.

~~~sh
node "$s/trial-rpc.mjs" --local-zero-v1 "$point" "$end" "$tip" "$binding" roles.json asked.ndjson received.ndjson -- headers.ndjson >part1.ndjson
node "$s/plan.mjs" trial-repair "$point" "$end" "$tip" "$binding" roles.json part1.ndjson -- headers.ndjson <choice >ask2.ndjson
~~~

The [offline converter](trial-rpc.mjs) requires one response per supplied request, exact IDs, a pinned canonical block selector, proof of the expected program and every selected slot. Only a proved inclusion with value `0x80` and a claimed zero can become a `local-zero-v1` record. A proved exclusion stays on the ordinary route. It validates the whole round before writing any output.

For each nonempty repair plan, repeat the conversion to a fresh file, pass **all** successful parts to the planner and stop on error. When the plan is empty, run the final verifier with exactly the parts held. For two parts this is

~~~sh
node "$s/account.mjs" trial-paths "$point" "$end" "$tip" "$binding" roles.json part1.ndjson part2.ndjson -- headers.ndjson <choice >held.json
~~~

A partial directory, a failed command or an empty redirect gives no evidence of a balance. Never import trial records into an ordinary Ethereum recovery.
