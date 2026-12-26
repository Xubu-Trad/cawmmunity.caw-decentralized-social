# Contract verifier version 1 records

Formats use the bounded JSON, canonical lowercase byte encoding, bounded integers and deterministic rendering of the transfer lane. Hashes labeled sha256 are hex digests of bytes. Slots are 32-byte big-endian quantities encoded as byte strings.

| Schema | Structure |
| --- | --- |
| oi09-contract-context/1 | Fixture path, capture schema, fixture SHA-256 and Git Blob, base and execution references, parent and child header hashes, parent state root, transaction hash and ordering, chain and revalidated London fee context, producer and finalization policy, recipient, proven code hash and sorted slot identities. |
| oi09-contract-computation-input/1 | schema, context, context_sha256, raw_signed_transaction and parent_witnesses. Exactly three account witnesses, one with the proof-backed contract code and storage paths. The private expected-state fields are excluded. |
| oi09-contract-computation-record/1 | schema, verifier manifest identity, context and its digest, input SHA-256, signed transaction identity and fees, execution values and opcode trace, storage and account mutations, transaction post-state root, explicit finalization record, local finalized state root and scope limits. |
| oi09-contract-comparison-record/1 | schema, record, input and context digests, child header identity, authenticated receipt summary, receipt RPC metadata, computed and retained roots and individual comparison checks with MATCH or MISMATCH. |

The execution trace includes program counter, opcode, stack depths, cost, gas before and after, accessed slot when applicable, warmth, original and current values, proposed values and running refund counter. The record reports intrinsic, execution and pre-refund gas, tentative and surviving refund counters, refund cap, applied refund and net gas. The committed and discarded tuples each record slot, original value and proposed final value. The authoritative transition is derived from signed bytes and proved code and slots, and is independently rerun before commitment.

Storage mutations record the secure slot key and pre- and post-roots, with DELETE or REPLACE. Account rows carry secure key, old and new RLP, nonces, balances, storage roots and code hash. Trie inventories record authenticated known nodes, embedded paths and opaque references. Zero in resulting_slots identifies the absent storage value. A comparison requires authenticated storage absence or the matching nonzero proof.
