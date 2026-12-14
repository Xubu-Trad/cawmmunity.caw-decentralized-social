# Local execution replay and checkpoint selection

For the separate public network exercise, see [finalized Sepolia block replay and receipt verification](FINALIZED.md).

[Recorded run](local.json) · [Selection rule](selection.md) · [Rehearsal setup](../README.md#reproduce)

Two fresh Anvil processes agreed through block 132. One executed the social rehearsal. The second executed the resulting signed transactions again from a clean genesis. A separate reader selected block 130 from the two observed histories and verified the publication against that checkpoint.

| Check | Recorded result |
| --- | --- |
| Blocks after genesis | 132 with matching headers, state roots, transaction roots and receipt roots |
| Transactions | 134 signed transactions from 37 senders. 133 succeeded. The expected wrong-index recognition reverted. |
| Deployment | Nine matching runtime code hashes on the second node |
| Publication | Block 24, index 1 of 3, fee of 5,000 tCAW credited to two stakers |
| Selected checkpoint | Block 130 at depth 2, with 107 headers from the publication through the checkpoint |
| Public Sepolia, consensus and finality | NOT RUN |

## Reproduce

Use Linux with Node 24.20.0 and Anvil 1.5.1 on PATH. From the repository root, follow the [setup](../README.md#reproduce) through both lockfile installs and the pinned verifier checkout. Keep `verifier_dir` set to that checkout. No wallet, RPC URL or server is needed.

~~~sh
node --test release/sepolia/replay/*.test.mjs release/sepolia/check.test.mjs release/sepolia/mixed-post.test.mjs
node release/sepolia/replay/run.mjs "$verifier_dir" > replay.json
node release/sepolia/check.mjs --require-ready
~~~

The recorded run passed 55 tests and completed the integrated replay. The last command is a separate release gate and should exit 2 while public deployment is blocked. Expect the compiler to take several minutes. Each run generates disposable accounts. Compare counts, compiler inputs, assertions and agreement within the run. Account-dependent hashes will change between runs.

## How the comparison works

1. [The runner](run.mjs) checks the blocked candidate, its pinned inputs and the original [social test](../../../integration/local-console/registration/sepolia/test-social.mjs) digest. A Node module hook instruments only that test in memory. It fixes the genesis clock, starts a second process before the first transaction, runs the comparison before shutdown and closes both nodes. Each insertion point must match exactly once. The repository's test file, contracts and candidate pins stay unchanged.
2. [The replay](execute.mjs) takes only the 40 public test addresses from the source node. It writes a temporary genesis with a fixed balance of 10,000 test ETH per address, no deployed code and no imported storage. Both nodes must have the pinned Cancun genesis header, height zero, the expected chain ID, balances, nonces and empty account code. The extra account checks matter because this Anvil genesis header reports an empty state trie even when development accounts are funded. The second node has zero unlocked accounts and starts with mining disabled.
3. For every block, recover each signed sender, check the chain ID, canonical transaction encoding, Keccak hash, receipt labels and index, and rebuild the transaction and receipt tries separately. Submit the signed bytes in order to the second node, advance by one second and mine a single block. Repeat the body checks there. All transaction bytes, consensus receipt bytes, statuses, block headers and roots must match. No state dump, impersonation, account key or contract storage override is used to replay the chain.
4. Compare the mined successes and sole expected revert against the source test and verify the deployed code on the replay node. The recorded social assertions come from the source test. Calls that only simulated a denial have no mined transaction to replay.
5. The [selector](selection.mjs) checks both nodes directly, independently of the exporter. The exported post packet must match the observed branch through the capture tip before verification at the selected checkpoint. The rehearsal additionally requires that the selected block be exactly two below the expected tip and match the replay ledger.

The two SHA-256 summaries use compact `JSON.stringify` bytes. `genesisSha256` covers the generated genesis with sorted allocation addresses. `ledgerSha256` covers the ordered array of block summaries in the shape of `mixed`. The report contains neither account secrets nor the complete transaction stream. Reproduce the live comparison to obtain new evidence. A saved report alone cannot supply a trusted checkpoint.

## Limits

Both processes use one implementation and one operator. Agreement cannot identify a shared implementation error or prove what the public network accepted. The scope is this fixed local profile with nonempty blocks of at most 32 transactions each and signed transaction types 0, 1 and 2. This run does not establish independent administration, public canonical history, consensus finality or authorization to deploy.
