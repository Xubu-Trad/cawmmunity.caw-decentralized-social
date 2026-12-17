# Recover missing nodes and contract code offline

[ahdmesh's archive review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7789745550) found that several proofs share the same bytes. How many openings would fail if one of those records were lost? Can a second source repair exactly that loss?

## Reproduce from a checkout without a node or RPC

Use Node 24 from the repository root. There is no application installation, external archive download or wallet step for this exercise. These public examples are separate from the private funded trials.

```sh
r=release/sepolia/replay/fragments
node --test "$r/store.test.mjs"
node "$r/repeat.mjs" | diff -u "$r/observed.json" -
```

[The two saved response sets](../corroborate/WINDOW.md) each cover five storage paths at Ethereum Sepolia 12,351,158. The command checks both input digests. It extracts raw nodes, strips all provider and path labels, distributes distinct bytes across incomplete parts and reopens each request from the previously selected state root. It tests both orders and duplicated parts. The reader checks each answer with the [existing state-proof verifier](../../../../reference/ethereum-state-proof.mjs). The completed result compares every returned node and value against the original file.

[Measured results](observed.json) per source are identical.

| Retention test | Observation |
| --- | --- |
| Expanded paths | 66 node occurrences, 27,324 bytes |
| Unique nodes | 38, using 14,288 bytes before framing |
| Reach of a single loss | 29 affect one path, eight affect four, one affects all five |
| Split data | Zero complete paths on either side even with both programs. Five after combining. |
| Damage and repair | Each distinct node replaced by altered bytes in turn. All 66 affected lookups named the missing hash. Each recovered with only that record added from the other set. |
| Code absent or damaged without a length change | Each condition refused the one history lookup or all four beacon lookups as appropriate. Restoring the original bytes repaired them. |

Keep redundant copies of heavily shared records. Deduplication without redundancy increases the impact of losing one record. The two captures are comparison sources. They do not demonstrate separate ownership, present availability, or independent custody.

[Rebuild ordinary parent responses](PARENT.md) from the remaining fragments. The new [offline first-file recovery](PARENT.md#reconstruct-the-first-unavailable-file-on-each-parent) also covers both earlier public parents, using the actual records at the first point of failure.

## Input and trust

`openFragments([{nodes,code}, ...])` takes unordered arrays of encoded trie nodes and runtime bytes in lowercase hex with a leading `0x`. Each identifier is computed from the bytes with Ethereum Keccak. A provider cannot choose the lookup key or a balance. The reader needs an independently selected state root, address and zero to sixteen 32-byte storage keys. It bounds the aggregate to sixteen parts and 4 MiB of decoded input. Per part it permits 1,024 nodes of at most 1,024 bytes and 64 programs of at most 65,536 bytes.

`pool.read(root,address,keys)` returns a verified opening and the corresponding code. Missing bytes produce a `MissingPiece` with a type and hash. A proven absent account is distinct from a missing node. A nonempty code hash requires matching bytes. This example sources the two runtime programs from [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935) and [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788), using the runtime portion after the nine-byte initialization sequence. The example never executes them. This is a check on data availability under a specified root. It does not replay the two historical target blocks or authenticate a starting checkpoint.

## Apply to the funded experiment

This optional extension follows [the ordinary block procedure](../block-range/parts/README.md). Use a matching local trial with independently retained tip and program lock. Keep the files and feedback private. Use private directories, new output paths and the earlier variables for the checker and decoder. The exported parts contain only deduplicated terminal account nodes, with an empty code array.

```sh
umask 077
r=release/sepolia/replay/fragments
node "$r/funded.mjs" split "$out/part" 3 "$out"/state1/*.json "$out"/state2/*.json
# Disconnect all sources. Only the block directories and fragments are used.
node "$r/funded.mjs" recover "$out/check" "$out/decode" "$lock" 170 "$TIP" \
  "$out/from-parts" "$out/right" "$out/left" -- \
  "$out/part-2.json" "$out/part-1.json" "$out/part-3.json"
node "$d/parts/browse.mjs" "$out/check" "$lock" "$out/from-parts" 170 "$TIP" 97 report
```

The funded reader uses `proofOnly` solely as input to the existing decoder. The complete prefix must regenerate the four contracts from the original creation transactions. [Geth replay](../block-range/recover.go) checks their runtime bytes against the pinned build and account code hashes before accepting output. The program layout, local chain, clock assumptions and 4,096-height limit remain. No public state is accepted by this funded command.

The [trial test](../block-range/parts/test.mjs) checks this additional route against the intact reader, including loss of each part. On 17 December UTC both 170-block local histories were replayed with all five exporters stopped before recovery. Recombining three terminal proof fragments in reverse order reproduced the original bodies, proof nodes and final report. Omitting each fragment in turn prevented completion in all six cases. The later checks at height 97 matched a separately withheld proof. [Ordinary export results](../block-range/parts/first.json) keep the same format. Neither a local split nor a public proof repair establishes independent custody of the Community.CAW trial or restores signing authority.
