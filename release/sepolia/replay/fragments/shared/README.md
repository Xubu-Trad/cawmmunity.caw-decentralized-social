# Two Sepolia parents from shared proof records

[ahdmesh's fifth review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7791788707) reached `proof-1-0.json` in both examples. If you kept the four public base records per block, you can now rebuild **every remaining request** offline. Do this in a fresh directory. Keep your earlier partial results and provider errors intact.

This folder holds a dictionary of public Ethereum Sepolia trie nodes and runtime code. It contains no signed transaction lists, RPC credentials, private local trial or deployment inputs. The runtime bytes are data for historical verification. Do not install or invoke them. A copy distributed by this project is a shared source. Report its use even if you checked each byte yourself.

## 1. Check the two missing paths without any installation

Run at repository root in a clean Linux checkout with Node 24.20.0. No provider, wallet, address list, reference input folder, package install or execution client is required for this step.

~~~sh
set -eu
umask 077
d=release/sepolia/replay/fragments/shared
out=$(mktemp -d)
node --test "$d/dictionary.test.mjs"
node "$d/restore.mjs" examples "$out/first" > "$out/sample.json"
cmp "$d/sample.json" "$out/sample.json"
~~~

This writes paths 0 and 1 for addresses ending in 1 and 2 under each target in `$out/first`. [Sample](sample.json) distinguishes a file hash (compact JSON with a trailing LF) from the normalized proof digest. Each membership or exclusion path is verified against the corresponding parent state root. For an inspection with no writes use `node "$d/restore.mjs" sample`. A printed list of zero missing requests alone is insufficient.

## 2. Rebuild both inventories

You need only two operator directories, each containing `chain.json`, `header.json`, `parent.json` and `payload.json`. Keep each file in the [ordinary planner format](../../portable-inputs/README.md). They are the chain ID, child and parent headers and beacon execution payload envelope. The input is the result value, without an RPC wrapper. Other records in those directories are ignored. Supply your own independently obtained base files.

Use the locked [JavaScript environment](../../onboard/README.md) including ethers in `integration/local-console`. Use a checkout with the actual material files. An archive of the directory containing only pointer files will fail.

~~~sh
# Set A and B to the directories above. Keep out from the preceding step.
p=release/sepolia/replay/portable-inputs
node "$d/restore.mjs" restore "$A" "$B" "$out/ready" > "$out/check.json"
cmp "$d/ready.json" "$out/check.json"
for n in 12332195 12333044; do
  node "$p/plan.mjs" "$n" "$out/ready/$n" > "$out/plan-$n.json"
done
~~~

A is for target 12,332,195 and B for 12,333,044. A command failure or different report is **incomplete**. Preserve the partial output. Never reuse a partially written destination. Recheck the block identity, file format, environment and material hashes. A clean run should give [these input checks](ready.json).

| Target | Account batches | Deletion paths | Programs | Total recreated files |
| --- | ---: | ---: | ---: | ---: |
| 12,332,195 | 362 | 3 | 169 | 534 |
| 12,333,044 | 427 | 4 | 206 | 637 |

The [receiver](restore.mjs) derives the addresses and storage queries from the authenticated access list relative to the two pinned headers. The existing planner checks each proof, program, deletion path, request root and serialized input. Both input digests must also agree with the earlier [first](../loss-12332195.json) and [second](../loss-12333044.json) loss results. It rejects missing or surplus preimages. It makes no claim of execution, current finality, independent custody or starting trust.

## 3. Reproduce loss and execution separately

The restored folders can replace `records_a` and `records_b` in the [missing root and program tests](../PARENT.md#what-was-lost-in-the-full-examples). To repeat execution, follow the [portable procedure](../../portable-inputs/README.md) for the separate observer checkout, period files, gas and execution engines, and independently reviewed toolchain. Set `periods` and `observer` to those absolute paths.

~~~sh
node --test "$p/portable.test.mjs"
node "$p/reproduce.mjs" "$periods" "$observer" "$out/ready" files > "$out/observed.json"
cmp "$p/result.json" "$out/observed.json"
~~~

On 17 December 2026 UTC, a local replay from only the two reconstructed directories, pinned periods and separate tools produced the [same report](../../portable-inputs/result.json) including 105 and 117 ordered receipts with four and three reverts. Geth and EELS regenerated the receipts. Ethrex validated the payloads. Report SHA-256 `4e1fa4ee4363f83ed1aab1cb70b568e9b7dad6ac94c0ec0710b0bdb150d9930a`. Repeating those same two blocks adds no unique receipts.

## How to replace this source

Given both full operator directories, rebuild using `node "$d/create.mjs" "$fullA" "$fullB" "$out/new"`. To test a regenerated dictionary without changing the checkout, run the following from the root.

~~~sh
node --input-type=module - "$out/new" <<'JS'
import {readDictionary} from './release/sepolia/replay/fragments/shared/dictionary.mjs'
console.log(readDictionary(process.argv[2]).summary)
JS
~~~

The [manifest](material/manifest.json) describes 36 gzip chunks totaling 4,220,175 bytes. Each decoded line is a canonical pair of membership bits (1 for A, 2 for B, 3 for both) and one lowercase hex value. Values sort lexically within their type. Each decoded stream has a separate SHA-256 pin in the reader. Gzip output can vary with the library. Compare decoded stream hashes and authenticated input identities if compressed bytes differ. The reader limits each chunk to 205,000 compressed and 360,000 decoded bytes. Neither filenames nor programs from a remote archive are run by the decoder.

| Type | A | B | Common | Distinct | Raw bytes stored once | Duplicate bytes avoided |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Trie nodes | 4,305 | 5,869 | 293 | 9,881 | 3,192,924 | 70,066 |
| Code | 169 | 206 | 58 | 317 | 2,327,519 | 503,055 |

These sizes describe the specific preimage bytes, excluding JSON and compression. For the two first eight-node paths alone, the four shared nodes account for 1,452 bytes. Our tests remove one node at a time and reproduce that dependency. The reviewer's exhaustive subset experiment remains separately attributed. These figures do not predict other blocks' storage ratios.

Please report the source revision, which base files you supplied, what remained local, the exact first unavailable record or differing digest, and whether you actually reran the engines. Share no private data. These public examples and the [local funded-name histories](../../block-range/state/README.md) use different chains and evidence. A successful public replay does not establish independent recovery of a funded Community.CAW name.
