# Resume a funded-name holdings check after losing an archive

A reader can collect evidence from a local archive, stop, and continue against another one. The only inputs retained from an archive are checked header fields and verified proof results. Recovering balances does not prove how a name changed hands. Every successful view says **INCOMPLETE_HISTORY**.

[Join two incomplete private stores](REOPEN.md) after the original sources disappear. Check the result in a fresh process or carry back only the missing replies without updating the original files.

The two historical rehearsals retained nonstandard zero leaves. Their [separate offline diagnostic](TRIAL-RPC.md) is limited to those local fixtures. Never use it as a fallback for a failed ordinary proof.

## What the reader trusts

Bring the end height and its independently authenticated hash, the intended point, the program binding and the [four roles in order](HOLDINGS.md#with-an-ordinary-archive-of-a-matching-trial). Check the implementations and layout before interpreting amounts. Use only matching test data. An endpoint cannot replace the pins or choose a fallback block. The chain ID check is a routing check. A person can run many endpoints.

* The reader walks from the tip back to the target using block requests with transaction hashes. At each height it recomputes the header hash and checks the parent link. It asks for no transactions, receipts or publication bodies.
* [The planner](plan.mjs) asks for storage at the **exact target block hash** with `requireCanonical`. Each role must match the configured address and runtime code hash. Each requested slot must have a valid proof, including an exclusion when showing ordinary zero. Keep the separate tagged zero format of the old local EVM out of this path.
* A missing or invalid response can be replaced only by a verified result for that same request. Otherwise collection stops. The next invocation checks installed evidence before asking for missing pieces. A bad local record, wrong pin or program mismatch never gets silently overwritten. Start a fresh directory for damaged evidence.
* After acquisition the process reopens its own files and regenerates the entire plan. The offline command does this again, verifies the packed proofs and reproduces the account view. It trusts no completion flag.

## Run without a wallet or public RPC

Use Node 24.20 or later in the 24 line on a private POSIX filesystem with hard links and directory sync. Run from the repository root. The second command uses the existing [Go module](../../geth/go.mod) and the pinned go-ethereum libraries. Prepare its dependencies locally before disconnecting.

~~~sh
set -euC
umask 077
d=release/sepolia/replay/block-range
s="$d/state"
node --test --test-concurrency=1 "$s"/*.test.mjs "$d"/logbook/*.test.mjs
bin=$(mktemp -d)
(cd release/sepolia/replay/geth && GOPROXY=off GOWORK=off go build -mod=readonly -o "$bin/ordinary" ../block-range/state/testdata/ordinary.go)
node "$s/refill-check.mjs" "$bin/ordinary" >"$bin/measured.json"
cmp "$bin/measured.json" "$s/results/refill/invented.json"
~~~

This exercise uses invented examples. The [first process](testdata/ordinary.go) has blocks and no account state. A first read must stop without printing a balance. A second process has the selected header, account trie nodes and hashed storage tables. It has no CAW-specific request plan or expected output. It builds storage tries with go-ethereum and answers the requested paths. Both services stop before a fresh reader reproduces the holdings from disk. The control is a separate read of the complete storage tables. This tests a small RPC fixture. Testing a full archive node remains separate.

In two runs, all **10** cases matched and the [aggregates](results/refill/invented.json) were byte-identical. There were five examples under each of two request strategies. On Ubuntu with Node 24.20.0, Go 1.27.5 and go-ethereum 1.17.11, all **127** state and logbook tests passed with zero skipped. In one test the collector is killed while awaiting its third proof. The replacement source provides only three further proofs. No previous header or successfully stored proof is requested again. Killing a process does not demonstrate durability through hardware failure.

## Collect against your own independently retained test data

This path accepts one to three distinct local URLs of the form `http://127.0.0.1:PORT` with an explicit non-default port. Each local interface must serve the intended archive directly or through an already configured and authenticated operator connection. The reader neither establishes that connection nor manages its credentials. The collector has no public RPC default. It refuses redirects and the Node environment proxy option. It never falls back to the latest block. The supported trial uses the existing bounded Cancun headers and Sepolia chain ID, with heights from 5 to 4,096. Do not use this with the current public Sepolia head.

Use a private working directory on a trusted system and the absolute path to the reviewed source. Keep the role file, selected name, replies and output private. Put one lowercase alphanumeric name of at most 64 characters in `choice`. Only the reader receives the literal name, on standard input. Requested paths and access timing can still identify it. Choose a fresh directory under a private parent. The command creates the final directory. Use one collector per directory.

~~~sh
set -euC
umask 077
s="$checkout/release/sepolia/replay/block-range/state"
node "$s/refill.mjs" --collect vault start "$point" "$end" "$tip" "$binding" roles.json "$first" "$second" <choice
~~~

The command emits counts only after verifying the result from disk. If the first source disappears, keep the directory and repeat with the original pins and a replacement interface. A failed command exits nonzero. Never use an empty or partially written redirected file as a view.

~~~sh
node "$s/refill.mjs" --collect vault start "$point" "$end" "$tip" "$binding" roles.json "$replacement" <choice
~~~

Disconnect the sources completely. Then run

~~~sh
node "$s/refill.mjs" --offline vault start "$point" "$end" "$tip" "$binding" roles.json <choice >view.json
node "$s/refill.mjs" --pack vault start "$point" "$end" "$tip" "$binding" roles.json <choice >packed.ndjson
~~~

Use `start` for [the usual 13-key opening](COMPACT.md). To use the 11-key strategy, choose `compact` in every command. Keep the original evidence. A [packed result](COMBINE.md) still needs checked headers, roles and independent pins on the receiving end.

**Still open.** No separate custodian held these fixtures. A decisive external test requires independently acquired matching archive data and pins, with the builder unavailable. Compare only agreed aggregate counts, the source revision, the first missing record type and the acquisition method. Keep individual names, amounts, paths, pins and access details private. The reader does not recover keys or establish signing authority, finality, the complete timeline or the independence of its sources.
