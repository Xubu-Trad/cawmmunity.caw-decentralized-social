# Repair ordinary historical parent requests without a provider

[The independent review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7789745550) stopped at the first missing account proof on one route and the two HTTP archive downloads on the other. This is a third way to supply bytes **if another holder actually has them**. An execution client cannot recover an arbitrary missing preimage from its hash.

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

**Current boundary.** The small check runs on both later proof sets. Running the full new file path on both earlier target parents remains pending. Even a complete plan checks inputs only. The [original independent execution and finality procedures](../corroborate/LINEAGE.md) remain necessary. This path does not grant wallet authority, authenticate the starting root or attest who operates an archive.
