# Recover a username after the builder is gone

An archive can disappear halfway through an export. Keep the valid records and ask any other holder for the missing heights or account proofs. The reader needs no running server, website, name index, receipt service or builder package of selected events. It starts from a **separately retained end hash** and a pinned program lock. Select a name or a post only after disconnecting.

**Current limit.** Both funded histories below came from one operator. No independently operated archive of the same Community.CAW chain has been demonstrated. The public Sepolia check demonstrates that independent sources can supply the input format. The historical Sepolia blocks do not contain these local trials.

## What the final proof binds

[ahdmesh's second review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88#issuecomment-7789401995) distinguishes choosing a username after collection from recovering an arbitrary application. This collection is name-independent. The four deployments in blocks 1–4, trial clock, chain, height bound and pinned program lock remain specific to these trials. The reader takes the tip from the caller and cannot certify its origin.

The CLI now prints an `evidence` field with each report, account, post or search result. Only the four terminal account proofs bind the trial's storage roots, which include touched zero-valued slots. The zero-omitting roots are internal comparisons. For an earlier selection both representations are derived through replay. Seeing equal root bytes does not upgrade their provenance. `differentAtSelection` and `differentAtEnd` identify the contracts where representation matters. The historical aggregate digests remain unchanged in format.

If an archive retained fragments of account proofs, use the [offline repair procedure](../../fragments/README.md). Its public five-path comparison also runs without a trial archive. Do not publish raw trial data.

**Python-only receiver.** An operator holding ordinary RPC response files can [derive the requests and recover the transfer with the execution specification alone](../eels/ORDINARY.md). This removes the need to compile Geth for that path. The original two-engine comparison remains available.

## First check for someone without a trial archive

Use the [offline build](../ORDINARY.md#build-offline) for `out/decode` and `out/check`. It sets `d`, `lock` and `out` from the repository root. The programs use Node 24 on a POSIX filesystem. Only the explicitly named capture steps read from providers.

```sh
s=$d/parts
node "$s/sepolia.mjs" fetch "$out/a" publicnode tenderly panda
node "$s/sepolia.mjs" fetch "$out/b" tenderly publicnode panda
# Disconnect. Either directory is sufficient.
node "$s/sepolia.mjs" check "$out/a" "$out/decode" > "$out/a.json"
node "$s/sepolia.mjs" check "$out/b" "$out/decode" > "$out/b.json"
cmp "$out/a.json" "$out/b.json" && cmp "$out/a.json" "$s/sepolia.json"
```

Each provider label can instead be a read-only loopback endpoint of your choice. The clock, fingerprint and dependency assumptions behind [the end header](../../corroborate/WINDOW.md) remain explicit. These pins reproduce a historical observation. Decide independently whether to trust that header.

* PublicNode and Tenderly each supplied a different half of Sepolia 12,351,153–12,351,158. Swapping halves reproduced the same normalized block bytes. There are 911 transactions. The decoder verified the header chain, transaction and withdrawal commitments and sender labels. This command does not execute the public transactions or verify receipts.
* ethPandaOps supplied four proofs at the last state root. Two paths cover comparison contracts and two cover Ethereum system accounts. No application API is called. The reader tried both directory orders and refused four incomplete sets. See [expected hashes and the first missing input for each](sepolia.json).
* If a provider cannot answer, report the height or method. Use fresh destination directories. A missing record is an incomplete experiment, never a zero balance.

## Funded recovery from ordinary files

This step needs an independently held matching **local** chain. Its chain ID alone cannot identify it. Never point this trial at public Sepolia. The holder need not know whose history will later be requested. Keep the raw records, proof requests and console output private. A full block may contain signed transactions. Do not broadcast them.

1. The reader obtains the end hash and program lock independently of the file source. The archive holder exports an interval of ordinary full blocks. A different machine can finish any gap. A file named `78.json` is the UTF-8 JSON result of `eth_getBlockByNumber("0x4e",true)`, without the JSON-RPC envelope. Ordinary exports following this convention also work without the capture script.
2. The offline reader constructs a four-address request from the verified chain. Each holder can return any subset. A proof file is named `170-0x<lowercase-address>.json` and contains the result of `eth_getProof(address,[],"0xaa")`. Its data is checked against the independently anchored state root. No username, earlier proof, application address list or financial assertion is supplied to the reader.
3. Stop the sources and assemble the private directory. Order is unimportant. The reader works back from the hash, checks each segment with the ordinary decoder, divides an unavailable segment into smaller ranges, and tries alternatives. A file with an incorrect origin or a damaged proof cannot override a valid alternative. If none survives, the reader identifies the missing height or proof ordinal. Supply a fresh part for that record, reuse all previous parts, and retry into an unused destination.

```sh
# Examples of the independent roles. Move the files privately between them.
# RPC_A etc. are operator-selected local read-only ports.
umask 077
node "$s/capture.mjs" blocks "$RPC_A" 1 77 "$out/left"
node "$s/capture.mjs" blocks "$RPC_B" 78 170 "$out/right"
node "$s/join.mjs" plan "$out/check" "$out/decode" "$lock" 170 "$TIP" \
  "$out/left" "$out/right" > "$out/request.json"
node "$s/capture.mjs" proofs "$RPC_C" 1 2 "$out/state1" "$out/request.json"
node "$s/capture.mjs" proofs "$RPC_D" 3 4 "$out/state2" "$out/request.json"
# No server is needed below.
node "$s/join.mjs" recover "$out/check" "$out/decode" "$lock" 170 "$TIP" \
  "$out/restored" "$out/right" "$out/left" "$out/state1" "$out/state2"
node "$s/browse.mjs" "$out/check" "$lock" "$out/restored" 170 "$TIP" 97 report
```

Capture uses new private directories. The receiver allows at most 16 unique directories, one MiB per record, 4,096 blocks, 16 MiB of assembled bodies and bounded read/retry budgets. Subdivide large exports or remove irrelevant inputs if a budget is exceeded. No name is required to produce the aggregate comparison. Different ports or folders do not prove independent operation.

## Read a history privately

Append `account nightjar`, `find @nightjar`, `find '#topic'` or `post 0x…` **instead of** `report` in the last command. Use only trial names and public trial text. Command arguments may remain in shell history. These options return private local output. They rebuild from the two checked binary inputs. A stored index, a report or the file names never supply authority. Check the original writer and epoch on the post separately from the current owner. The same post can be found by its committed ID after a transfer. An unavailable history cannot fall back to a stored search result.

In `report`, `comparison` and `terminal` use the [two-engine normalization](../eels/compare.py). Compare against `accountViews` at the selected and final heights on the matching history. A direct account proof exists only at the end. The older view is derived by replay. The separate withheld-proof test additionally verifies its original data after selection.

## Repeat the controlled trials

```sh
# RETAINED holds blocks.rlp and end.nodes. OTHER holds a different trial.
# EXPECTED is first or second. WITHHELD_97 is a separate proof file.
node "$s/test.mjs" "$out/check" "$out/decode" "$out/serve" "$lock" \
  "$RETAINED" "$TIP" "$OTHER" "$out/trial" "$WITHHELD_97"
node "$s/browse-test.mjs" "$out/check" "$lock" "$out/trial" "$TIP" \
  "$d/eels/results/$EXPECTED.json"
```

The [first](first.json) and [second](second.json) runs stopped the exporter just before block 78 and kept the partial files. Five useful block parts, two proof parts and a conflicting source exercised the offline receiver. It used 170 blocks, 29 transactions and four end accounts in each trial. Eight failures per trial were required, including a gap, a missing path, a different fork and an attempt to overwrite the output.

Both trials changed the owner at block 20 and retained the original post writer. At 97 each held 144,800 test CAW available and 200 staked across two names. Escrow ended at zero. The [first](first-find.json) and [second](second-find.json) searches matched the historical digests at all 11 heights per trial. The separate [EELS and Geth run](../eels/README.md) on the restored bytes matched the original reports. These are contract checks with synthetic gas headroom. They do not establish a full Ethereum world state, external custody, current control of keys or release approval.

For a useful independent report, give the revision, tool versions, how the archive and tip were obtained separately, where the builder was unavailable, the aggregate digests or first missing record, and what could not be tested. Never post raw transactions, account details, service credentials or a private archive.
