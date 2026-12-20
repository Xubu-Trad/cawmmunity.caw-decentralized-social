# Recover a funded name after two partial archives go offline

The [offline reader](reopen.mjs) opens one to four private directories saved by [refill.mjs](REFILL.md). No complete copy is necessary. A holder can join an ordinary opening to a compact one and bring back only the remaining answers on disk. The tool never updates a source directory, accepts a URL or contacts a provider. Published website identities are unrelated to this process.

## Reproduce with invented data

Use Node 24.13, a private Linux filesystem and the pinned Go toolchain and dependencies already installed. From the repository root run the following commands. The test starts short-lived loopback processes for invented data only. The final read starts in a fresh process after every source has stopped.

~~~sh
set -euC
umask 077
s=release/sepolia/replay/block-range/state
out=$(mktemp -d)
(cd release/sepolia/replay/geth && GOPROXY=off GOWORK=off go build -mod=readonly -o "$out/ordinary" ../block-range/state/testdata/ordinary.go)
node "$s/reopen-check.mjs" "$out/ordinary" > "$out/report.json"
cmp "$out/report.json" "$s/results/holdings/reopened.json"
node --test --test-concurrency=1 "$s"/*.test.mjs "$s"/../logbook/*.test.mjs
~~~

In the [ten trials](results/holdings/reopened.json), one process serves headers. Two separate [Go fixture](testdata/ordinary.go) processes each get the account nodes and only two of the four storage tables. An empty storage tree sometimes allows a valid exclusion even where no table was supplied. All twenty attempts to read a single retained directory were incomplete. A separate process with just the pool table supplied any remaining requests.

| Account | Opening | Trials | Extra requests per trial | Verified packed bytes |
| --- | --- | ---: | ---: | ---: |
| Zero stake | Ordinary | 1 | 0 | 8,219 |
| Zero stake | Compact | 1 | 0 | 7,466 |
| Positive stake | Ordinary | 4 | 1 | 18,304–20,123 |
| Positive stake | Compact | 4 | 2 | 18,304–20,123 |

The complete storage table stays with the test harness for comparison. Each final view matched its account, pool, wallet nonce and token holdings. Every packed file also passed the proof reader. The local regression tests cover split headers, opening strategies mixed within one read, a damaged duplicate, reversed input order and replies that supply just part of an outstanding request.

## Operate on separately held copies

Bring an independently authenticated end height and hash, a selected height, the program binding and the verified four roles in order. See the [trust inputs](REFILL.md#what-the-reader-trusts) and [recovery cost comparison](WIRE.md). Keep name, endpoints, block choices, request keys, paths, replies and output private. Storage paths can reveal a guessable name even if the plaintext name never leaves the reader.

Use a private directory under a trusted parent. Store directories must belong to the current user with no group or other permissions. Use regular files private to the same user. No concurrent writers. Each source needs its own matching scope record and a compatible subset of evidence. Repeating a directory is an error. The receiver reads only the records for locally regenerated requests. A damaged matching copy stops the check even when another copy looks valid. Preserve the damaged source separately and use another verified copy.

The variables below point to pre-existing private inputs. The argument after the mode is `repair` or the opt-in `repair-start`. Keep it and the other arguments consistent through the exchange. Start with a fresh output directory. Leave the name in a file and supply it on standard input.

~~~sh
set -euC
umask 077
s=release/sepolia/replay/block-range/state
out=$(mktemp -d)
set -- repair "$POINT" "$END" "$TIP" "$BINDING" "$ROLES" "$LEFT" "$RIGHT"
node "$s/reopen.mjs" --plan "$@" < "$NAME_FILE" > "$out/request-1.ndjson"
~~~

If the command fails, discard its output and stop. Missing headers or an invalid block cannot be fixed with storage replies. When the request file is empty after a **successful** plan, skip the reply steps and run the final read with the same arguments. Otherwise have a suitable archive answer just that batch using [ordinary proofs](HOLDINGS.md). Put the result in a private regular file. Accept ordinary result objects or successful JSON-RPC responses in NDJSON, one per line. Supply the first file after `--`, then append further replies in order.

~~~sh
set -- "$@" -- "$ANSWER1"
node "$s/reopen.mjs" --plan "$@" < "$NAME_FILE" > "$out/request-2.ndjson"
# Only if the second request is nonempty and was answered
if test -s "$out/request-2.ndjson"; then
  set -- "$@" "$ANSWER2"
  node "$s/reopen.mjs" --plan "$@" < "$NAME_FILE" > "$out/request-3.ndjson"
fi
~~~

A reply may provide fewer keys than requested. It may never repeat a key or supply unrelated keys. Each file must advance the exact local plan. The tool takes at most 12 carried files, 8 MiB each, with a 16 MiB combined evidence limit. Never treat an empty or redirected file as the result. Check the command's exit status.

~~~sh
node "$s/reopen.mjs" --read "$@" < "$NAME_FILE" > "$out/private-account.json"
node "$s/reopen.mjs" --pack "$@" < "$NAME_FILE" > "$out/private-proofs.ndjson"
~~~

## What remains open

Only ordinary proofs for this local rehearsal layout are accepted. The special retained-zero encoding in two historical trials has no fallback here. Every successful account read remains **INCOMPLETE_HISTORY** with zero publications checked. The proof bundle still requires authenticated headers and program identities. No statement follows about private keys, signing authority, consensus finality, public deployment or full activity history.

The processes stopped, but one operator ran all of them. A distinct holder must retain matching evidence separately, authenticate the starting trust independently and reproduce the read after the builder goes offline. Report only agreed aggregate results and the first missing evidence type.
