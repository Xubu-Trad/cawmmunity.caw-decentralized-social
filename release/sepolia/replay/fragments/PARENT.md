# Repair ordinary historical parent requests without a provider

[The independent review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7789745550) stopped at the first missing account proof on one route and the two HTTP archive downloads on the other. This is a third way to supply bytes **if another holder actually has them**. An execution client cannot recover an arbitrary missing preimage from its hash.

## If you retained the four base files per block

The [two-parent dictionary](shared/README.md) supplies the public proof nodes and runtime code for **all** the remaining requests, including `proof-1-0.json` reported in [R-05](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7791788707). You can also verify the first two addresses under both roots without the base files. Separate input checks, actual execution and independent acquisition when describing your result.

## Small check for anyone with the checkout

Use Node 24. No network, installation step or patient retry of a refused request is required for this data check.

~~~sh
r=release/sepolia/replay/fragments
node "$r/check-repair.mjs" | diff -u "$r/requests.json" -
~~~

This tests [request reconstruction](repair.mjs) against **later public data** from block 12,351,158. We form planner-shaped requests for those paths, drop all response labels, divide the contents into two partial inputs and merge by hash. In both saved samples we reconstructed three proof batches covering five storage values, two matching programs and one additional path with a required child hash. That extra request exercises the sibling filter. It is not a historical deletion experiment.

Removing one shared root record blocked all six requests. One correct copy repaired all six. Removing code left two specific requests unresolved. Seven invalid request sets were refused. The two sources give the same [recorded result](requests.json). These checks do not supply the earlier proofs or a new historical execution.

## Repair in a private operator directory

Use the environment for [the ordinary planner](../portable-inputs/README.md). The two supported target heights remain 12,332,195 and 12,333,044. Work in a separate directory for each height. Keep raw inputs private. You need the independently obtained chain ID, target execution header, parent execution header and beacon payload in the planner's normal files. An archive provider cannot replace those anchors with a claim in a fragment.

1. Each participating holder passes one or more raw proof, code or supplemental responses (JSON result values) to `pack`. Partial holdings are welcome. The packer removes application metadata, addresses and asserted values. It retains the encoded trie nodes and code, so treat the resulting records as private. This operation establishes no authenticity.
2. Transfer the resulting parts privately. The receiver takes the four base files and local copies of the parts. The programs have no downloader. Choose a fresh destination. The original operator, API and witness publisher may all be offline.
3. Compare any logged missing hashes with a different holder. One missing item can block several requests. Counts cover the first missing dependency of each pending request in the current stage only. Adding one item may reveal the next gap. Retry with the union of parts and another unused output path.

~~~sh
umask 077
r=release/sepolia/replay/fragments
n=12332195
# On a holder with the named records, for example
node "$r/parent.mjs" pack "$out/holder-a" "$records"/proof-*.json
node "$r/parent.mjs" pack "$out/holder-b" "$other"/code-*.json "$other"/sibling-*.json
# On the disconnected receiver
node "$r/parent.mjs" restore "$n" "$base" "$out/attempt-1" \
  "$out/holder-a"/*.json "$out/holder-b"/*.json
node "$r/../portable-inputs/plan.mjs" "$n" "$out/attempt-1"
~~~

The base contains `chain.json`, `header.json`, `parent.json` and `payload.json`. A receiver copies those four values into a new directory, checks the chosen header and its parent, then regenerates the requests using the existing planner. It accepts no externally supplied request list. The first stage derives the address and storage reads from the committed access list. The second includes code and all the required supplementary paths, including a3 where requested. A code record is selected by its proven hash. A sibling path must contain the required encoded node. A final run of the planner checks the reconstructed files and produces the original serialization digest when complete.

The program returns status 2 and `INCOMPLETE` when specific bytes are absent. A malformed record, invalid input or pre-existing output produces status 1. Keep partial outputs separate. Never label them complete. One invocation accepts up to sixteen parts and 4 MiB of deduplicated raw input per pack operation. The receiver also limits the combined decoded input to 4 MiB **including** duplicates. A larger set requires separate preparation and review of resource requirements.

## Reconstruct the first unavailable file on each parent

[The review stopped at the first historical account proof](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7789745550). On 17 December UTC we independently requested that path from the other endpoint in each case. Both requests use the parent block hash with `requireCanonical: true`. They concern Ethereum precompile address 1, with no storage keys. There are no private trial transactions here.

| Block to execute | Parent height for the read | Earlier capture | Other endpoint | Trie nodes matched | Unique to the first batch |
| --- | ---: | --- | --- | ---: | ---: |
| [12,332,195](first/12332195.json) | 12,332,194 | ethPandaOps | Thirdweb | 8/8 | 5 nodes, 1,984 bytes |
| [12,333,044](first/12333044.json) | 12,333,043 | Thirdweb | ethPandaOps | 8/8 | 6 nodes, 2,516 bytes |

Start from the repository root with Node 24 on Linux. This part needs no downloaded module, API access, builder process or prior archive. The [small reader](first.mjs) recomputes both execution header hashes, checks the parent link and reconstructs the account from raw public nodes. It takes no balance or nonce from a fixture. The output is a normal account proof response. It matched all fields in both the earlier file and the fresh response per height. The tests also substitute the wrong parent, alter account fields and drop and replace each individual record.

~~~sh
set -eu
umask 077
r=release/sepolia/replay/fragments
out=$(mktemp -d)
node --test "$r/store.test.mjs" "$r/fill.test.mjs" "$r/first.test.mjs"
for n in 12332195 12333044; do
  mkdir "$out/$n"
  node "$r/first.mjs" rebuild "$n" sample "$out/$n/proof-0-0.json"
  node "$r/first.mjs" check "$n" sample "$out/$n/proof-0-0.json"
done
~~~

In `sample` mode the address and child hashes are fixed. To verify that this address really is first in the access list, replace `sample` with a directory containing the four base files described above. This additional mode uses the dependencies of the original planner and checks the access-list commitment. The two small samples contain only header fields and public proof nodes. Anyone can supply those same bytes. Initial trust and the actual identity of archive operators remain separate questions.

Try fresh acquisition as a separate observation. The following two read-only commands contact the named endpoints. A provider may decline historical requests. Keep that failure in the record, even if rebuilding the sample worked.

~~~sh
node "$r/first.mjs" fetch 12332195 sample "$out/fresh-a.json" thirdweb
node "$r/first.mjs" fetch 12333044 sample "$out/fresh-b.json" panda
~~~

### Which digest should match?

The check reports both the file SHA-256 and a digest of the verified fields. For the latter use the seven keys in alphabetical order, preserve element order within each array, serialize compact UTF-8 JSON without a final newline and hash with SHA-256. This convention applies to these two zero-storage-key records only. Every field is checked against the reconstructed path before comparison. Keep file digests when assessing exact provenance.

* At 12,332,194 the verified digest is `1bdcdc653aa65d5d82d14b36961405d70b46a0a2888114713ca648eaae062803`.
* At 12,333,043 it is `50f85b3edd8e2d2fce1de4ee75022d03ec436b4fec0ab6ffd3a8b0c0bd6b6cc4`. Two 7,500-byte local files from the same service began with different keys (`address` and `accountProof`). Their file SHA-256 values were `2175b613b9746b2497eac89afae8e3b43d6584e0dde6e425e7f5c05a118346c0` and `a7fa50c3146a9475d516a3a46686fc935a994c524f22caf3642730042a9f60b2`. All seven fields and all eight nodes matched. This reproduces [the ordering issue identified during review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/87#issuecomment-7790616213).

If the first path is the only missing proof in an otherwise complete directory, rebuild it directly to that unused filename. Re-run the planner. If the whole parent is unavailable the next request will still be missing. A first path alone cannot recreate all the other paths or execute either block.

## Supply just the missing bytes

A holder with the requested record can use [fill.mjs](fill.mjs) offline. Set `kind` to `node` or `code` and `hash` to an exact hash printed by the receiver. Only the holder selects the local files. The command never contacts the requester. Review the requested hashes and keep private material private.

~~~sh
node "$r/fill.mjs" "$out/replacement.json" "$kind" "$hash" "$holder"/*.json
node "$r/parent.mjs" restore "$n" "$base" "$out/retry" "$remaining"/*.json "$out/replacement.json"
~~~

A holder may instead pass `list` followed by a JSON file containing the reviewed `missing` array, with at most 64 requests. One invocation exports at most 450,000 decoded bytes. Exit 2 means a request remains unavailable, even if a partial file was written. Exit 1 means the check failed. The receiver still verifies every returned record under its own parent root.

## What was lost in the full examples?

[The removal check](loss.mjs) takes the original complete parent directory from the [portable input procedure](../portable-inputs/README.md). Give it a new private output directory for each attempt.

~~~sh
node "$r/loss.mjs" 12332195 "$records_a" "$out/trial-a" > "$out/a.json"
node "$r/loss.mjs" 12333044 "$records_b" "$out/trial-b" > "$out/b.json"
cmp "$r/loss-12332195.json" "$out/a.json"
cmp "$r/loss-12333044.json" "$out/b.json"
~~~

| Input metric | [First](loss-12332195.json) | [Second](loss-12333044.json) |
| --- | ---: | ---: |
| Unique trie nodes | 4,305 | 5,869 |
| First-stage requests blocked by one missing 532-byte root | 362 | 427 |
| Later proof requests sharing that root | 3 | 4 |
| Required runtime programs | 169 | 206 |
| Additional bytes to replace the one removed program | 437 | 437 |

The holder returned only the missing root and the missing program. Each new plan then produced the same input digest as the original complete capture. The removal trials deliberately use one locally held copy per block. The cross-provider first-path test above has a different boundary. Neither proves availability of a full independently operated archive. The planner checks inputs. [Execution and finality](../corroborate/LINEAGE.md) require separate checks.

## Did the repaired inputs actually execute?

Yes, for the two retained examples. After rebuilding the input directories, we supplied only those repaired directories to the execution reader. Use the [portable procedure](../portable-inputs/README.md) for the pinned observer, periods, execution engines and prerequisite checks. Continue from the removal example above, at repository root with absolute paths.

~~~sh
p=release/sepolia/replay/portable-inputs
mkdir "$out/recovered"
cp -R "$out/trial-a/repaired" "$out/recovered/12332195"
cp -R "$out/trial-b/repaired" "$out/recovered/12333044"
node "$p/reproduce.mjs" "$periods" "$observer" "$out/recovered" files > "$out/after-repair.json"
cmp "$out/after-repair.json" "$p/result.json"
~~~

The isolated full repeat on 17 December UTC passed all 11 portable tests. Geth and EELS agreed on 105 and 117 receipts in order, including four and three reverts. Ethrex checked payloads only. The report matched the published one byte for byte, SHA-256 `4e1fa4ee4363f83ed1aab1cb70b568e9b7dad6ac94c0ec0710b0bdb150d9930a`. An earlier concurrent run was interrupted during the second case. We reran the second case alone, then both cases from the repaired inputs. These are local execution results under the existing historical anchor. They do not establish another operator's retention.
