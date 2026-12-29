# Recover a funded local name without prescribing when it changed hands

[Keep the state on both sides of each funded writer transfer](TRANSFER-BOUNDARIES.md) before a fresh source goes offline. The end of a range alone cannot show what moved.

[Independent Geth report and private comparison steps](RECOGNITION.md) · Local Geth 1.14.13 archive mode under Cancun worked for one reviewer. They reported repeated times and explicit zero storage entries with Anvil 1.5.1. Preserve refusals. Never alter a history to pass this profile.

[Repair from two incomplete local disks](ROW-REPAIR.md) · Retain the private row order before a loss. Reassemble the original bytes offline and require the same receipt, then repeat the original reader checks.

[Outside observers](WATCH.md) can now retain their own headers and four program proofs and check the next point without the old service. A [local observer can check the same planned listeners before and during both recoveries](RANGE-WINDOW.md).

**Lost the original source?** [Extend a previously sealed local copy with just the missing range](EXTEND.md), or [join retained files offline](SPLICE.md).

A holder can now start with ordinary responses from a compatible local archive, even if a transfer happened at a different height or the archive has only the final storage trie. The reader takes the **whole** receipt history, checks all terminal account paths and builds the book before the user picks a name. No name, search term, private receipt, outside reference or round goes to the source.

This is a separate, bounded comparison. The [six-file path](custody-source.md) still requires its two storage points and the [witness process](custody-witness.md) keeps its original admission rules. This five-file program cannot issue a passing custody certificate. Neither the author nor the software can establish that a second person controlled a machine, held the data in advance or observed an outage.

For a separate comparison with two private stations, see [the paired procedure](range-pair.md). Each holder commits to a recovered result before seeing the other holder's answer.

## What was tested

Six inputs were checked twice on 25 December 2026. The two aggregate reports matched byte for byte on the repeat. For each input we stopped the capture process at its first terminal storage query, reopened its files in a **different process** on another loopback port and fetched zero receipt groups again. After the mock servers and proof helpers exited, isolated readers reopened the same archive for a full book and for one local spelling. The chosen account, its changes and its original writer matched. Each input had a transfer with positive credit, stake, direct earnings, staking rewards and pending rewards. These are different fields, **never five additive balances**.

| Input | Blocks | Individual receipts | Transfer | Final slots | Names / posts |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Reordered empty blocks and new times](range-example.json) | 20 | 17 | 18 | 36 | 2 / 2 |
| [Public exercise](range-example.json) | 12 | 17 | 12 | 36 | 2 / 2 |
| [Each derived exercise cut at 97](range-derived.json) | 97 | 25 | 20 | 40 | 2 / 3 |
| [Each derived exercise at 170](range-derived.json) | 170 | 29 | 20 | 33 | 2 / 3 |

The retimed input reuses the public receipts and changes the parent, timing and headers. It tests the reader, without claiming a valid execution. The two [recreated inputs](custody-derived.md) have new roots. The fixture serving the cut at 97 requires a dummy storage key. Only the returned account branch goes to the reference readers. Both recheck it. No original archive, witness or network is supplied by these tests.

An earlier run stopped during a proof request when the mock within the same process became unavailable. The rerun uses a new process with an empty environment to resume. The test still fails on a missing response. It also requires refusals for a different outside commitment, parent or length, omissions in each evidence class, altered receipt status or storage value, missing name and replaced private receipt. No partial result should be treated as recovered.

## Reproduce the public exercise

Linux, Node 24.20, Python 3, bubblewrap, util-linux, iproute2, working unprivileged namespaces, the [locked Go setup](../../geth/outside/README.md) and cached modules are required for the whole exercise. The first test command uses only Node. Work from this directory on private disk. Leave the public internet disconnected. The recorder tests need **loopback up** inside the test namespace.

~~~bash
set -euo pipefail
umask 077
unshare -rn node --test range-reader.test.mjs
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
tools=$(mktemp -d)
(
  cd ../../geth
  unshare -rn go test -count=1 -mod=readonly ./outside
  unshare -rn go build -mod=readonly -o "$tools/outside" ./outside
  unshare -rn go build -mod=readonly -o "$tools/ordinary" ../block-range/state/testdata/ordinary.go
)
isolated() {
  unshare -rn bash -ec 'ip link set lo up; exec node "$@"' inner "$@"
}
isolated range-check.mjs example "$tools/ordinary" "$tools/outside" | cmp - range-example.json
# Optional, only if you already have first/ and second/ from custody-derived.md
# isolated range-check.mjs derived "$tools/ordinary" "$tools/outside" "$DERIVED" | cmp - range-derived.json
# Whole logbook and state suites, including local source tests
isolated --test --test-concurrency=2 ./*.test.mjs ../state/*.test.mjs
~~~

## Agree the inputs before the outage

Use trusted, previously inspected readers. Do not accept an executable, a storage dump or a verification script supplied inside an archive. Use a dedicated account and no secrets or wallets. Every path below must be absolute, canonical, single-owner and on trusted local disk. Use 0700 directories, 0600 regular files, no links and only one writer. Keep the source, the reference observer and each holder separate. Record shared dependencies.

* Agree **N**, the last height in decimal (5–4096), and **PARENT**, the hash immediately before block 1, as a separate file of 64 lowercase hex digits without a prefix. Use independent knowledge of the intended chain. Agree the program manifest **ROLES** from a separate review. This JSON array holds four ordered pairs of lowercase 0x address and runtime code hash, in the same order as [the fixed trial](custody-reference.md).
* This path only accepts a local Cancun test chain with ID 11155111, the four creation blocks followed by supported ledger events, strictly increasing positive timestamps, no withdrawals and no blob transactions. The network number alone cannot establish that a chain is Sepolia. Never use a public endpoint for this experiment. At most 500 million aggregate gas, 128 names, 256 holders, 256 posts, 1,024 distinct terminal keys, 96 proof groups and 8 MiB per data file. Other reader limits also apply. An unsupported history is an incomplete result.
* The observer must hold their own prior origin, program manifest, canonical hash-only block responses 1 through N in **HEADERS**, and four terminal account proofs without storage keys in **ACCOUNTS**. Use one ordinary response per line. The reference sees no target spelling, activity records or storage requests. It cannot prove any particular operator exists. The observer privately authenticates their round, parent, height, program order and reference to each holder outside the data exchange.

~~~bash
# Observer only. Choose new, nonexistent output paths under private directories.
set -euo pipefail
umask 077
set -C
node -p "require('node:crypto').randomBytes(32).toString('hex')" > "$ROUND"
unshare -rn node range-reader.mjs reference "$N" "$PARENT" "$ROLES" "$ROUND" "$HEADERS" "$ACCOUNTS" "$JS_REF"
unshare -rn "$tools/outside" reference range "$ROUND" "$ROLES" "$HEADERS" "$ACCOUNTS" "$GO_REF" "$PARENT" "$N"
cmp "$JS_REF" "$GO_REF"
~~~

Each reader recomputes the full header path and terminal program proofs. The commitment covers the round, chain ID, origin, end height, terminal block hash and ordered program binding. Two implementations agreeing on data from a common source cannot replace a trusted independent route.

## Retain ordinary data, then stop the services

The source or holder uses a private read-only listener on 127.0.0.1 (port 1024–65535). No proxy or unlocked node. It must serve the local chain ID, hash-only blocks, block receipts (or individual receipts), terminal account proofs by height and [storage proofs](https://eips.ethereum.org/EIPS/eip-1186) for a [canonical block hash](https://eips.ethereum.org/EIPS/eip-1898). Pick a fresh WORK path below a private directory. A changed tip or invalid saved group stops collection.

~~~bash
style=block  # or single
node range-capture.mjs start "$style" "$N" "$PARENT" "$ROLES" "$WORK" "$PORT"
# After interruption only, with the same chain and private work directory
# node range-capture.mjs resume "$style" "$N" "$PARENT" "$ROLES" "$WORK" "$PORT"
~~~

Only the completed **ordinary** directory is transferable. Each holder independently saves the five regular files (chain-id.json, blocks.ndjson, receipts.ndjson, proofs.ndjson and slots.ndjson) in their own ARCHIVE. The provider sees which history and which keys were fetched for the whole book. This does not hide public chain data or network metadata. The recorder never asks which name will be selected.

~~~bash
# Holder, before the cutoff. REF is authenticated separately. RECEIPT must be new.
set -euo pipefail
umask 077
inputs=("$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$ARCHIVE" "$RECEIPT")
unshare -rn node range-reader.mjs seal "${inputs[@]}"
~~~

Keep RECEIPT outside the archive, backed by an independently retained fingerprint. It binds the reference, file names, lengths, byte digests and complete recovered result. A replacement archive travelling together with a replacement receipt is not rollback protection. Check that all holders can reopen their inputs from their own storage after a restart. Recreate the shell variables from previously retained notes. Stop on any change or ambiguous source. A separate observer must verify the actual outage, isolation and order of events. This exercise never shuts anything down.

~~~bash
# After the source and alternate routes are unavailable. Use fresh private paths.
mkdir -m 700 "$CHECK" "$BOOK" "$CHOICE"
python3 -I -B range-room.py check "${inputs[@]}" "$CHECK"
python3 -I -B range-room.py all "${inputs[@]}" "$BOOK"
# Local request in a private file, 1–64 lowercase ASCII letters or digits.
python3 -I -B range-room.py one "${inputs[@]}" "$CHOICE" < "$LOCAL_REQUEST"
~~~

The child process sees only the selected trusted modules and runtime, five private input pins/files, one archive and an empty output directory. Each pass rechecks the whole archive. Only the isolated reader's private.json contains account details. Treat it as data, never commands or HTML. The one-name result includes the original authorship, changes and activity. The full result includes every reconstructed account, social events and balances. Protect both. Wait for both holders to finish before comparing private answers. Public reports should contain only counts, agreed software revision, timing uncertainty, dependencies, evidence limits and the first failed step. Never publish private inputs, identities being tested, hashes of guessable names, pins, endpoints or local results.

Only terminal storage is checked against account proofs. Intermediate values come from replaying the receipt ledger. No raw transaction verification, signer recovery, public finality, proof of separate custody, proof of outage or authority over funds follows. A holder requiring intermediate state proofs must use the original two-point route. Do not relabel a derived or incomplete run as an original.
