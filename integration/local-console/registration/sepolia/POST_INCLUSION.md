# Recognizing a post in a shared block

The Sepolia candidate's [PaidLikes.sol](PaidLikes.sol) adds `rememberMulti` for first recognition. The original local chain-1337 contracts and their saved deployments remain unchanged. The new target requires chain ID 11155111. Local results here use Anvil with that ID.

## Reproduce the inclusion test

Use Node 24.20.0, Anvil 1.5.1 and the checked-in local-console package lock. From the repository root run the following commands.

```sh
npm ci --prefix integration/local-console --ignore-scripts
node integration/local-console/registration/sepolia/test-post-inclusion.mjs
```

The harness creates its own loopback node with a disposable account. The publisher in this **proof-only test** emits the real event shape without requiring a stake. The test checks the following cases.

- A single publication using the original ABI and both transaction positions in a two-transaction block.
- A 258-transaction block containing legacy and EIP-1559 envelopes. Ten publications are recognized at indices 0, 1, 7, 15, 16, 127, 128, 255, 256 and 257. This covers short, extended and compressed paths. Index 7 includes an unrelated trailing log.
- Fifteen rejected calls covering wrong emitter, revert, missing or unrelated logs, ambiguous double publication, incorrect header, transaction, receipt, index and paths, and an expired block reference.
- Four builder rejections covering stale input, a changed branch, substituted raw transaction and changed receipt elsewhere in the block.
- Recognition is possible exactly 256 blocks later. At 257 the native block hash is unavailable. Prior recognition remains in the mapping.

## How the paid actions use the proof

1. Look up `likes.authorOf(postHash)`. If the result is nonzero, recheck that it matches the expected author. Existing like and reCAW calls can use the remembered author.
2. For a recent unrecognized post, load the block by its expected hash. Use the original `remember` path for a single transaction or [multiPostProof](../multi-post-proof.mjs) and `rememberMulti` for a shared block.
3. Anyone may submit this recognition call. Check the returned hash in simulation and verify the stored author after the transaction succeeds. Recognition costs native gas and takes no CAW. Keep that cost visible before signing.
4. With the author remembered, use the unchanged like or reCAW ABI with an empty legacy proof tuple `[0,'0x','0x','0x']`. PaidReCAWs reads the same PaidLikes mapping. Fee, staking and authorization checks still apply.

The builder reconstructs both complete roots using the repository's [ordered trie](../../../../reference/ethereum-block-transactions.mjs) and the [block reader](../single-post-proof.mjs). It submits only the header, selected transaction and receipt, shared transaction index and authenticated branch or extension nodes. The verifier anchors the header to the native block hash, derives both paths from the same canonical RLP index and reconstructs both terminal leaves from the exact envelope bytes. A successful receipt must contain exactly one Published event from the selected pool. The post ID is Keccak-256 of the raw transaction. Multiple publications inside a single transaction cannot share that ID.

## Limits

The Node builder requires raw transactions and full receipts in the selected block. It accepts 2–4096 distinct transactions, at most 8 MiB of combined envelope data and at most 65,520 bytes per selected envelope. Its age limit is 255 at capture to leave one block for inclusion. The contract accepts indices through 65,535. The verifier depends on canonical Ethereum execution trie nodes and the configured publisher contract. This evidence establishes recent inclusion and a successful publication event. Independent finality, long-term availability of unseen posts and public network deployment remain separate checks.
