# A funded username changes hands on two local nodes

[Run the exercise](funded-rehearsal.mjs) · [Recorded result](funded-rehearsal.local.json) · [Release gate](candidate.json)

A writer hands @nightjar to an ML-DSA-65 contract wallet while the name has spendable credit, a stake and earnings. A second name reacts to the original post. The new owner publishes, unstakes and withdraws. The original writer remains credited on the old post. Both participants can leave the vault empty.

**Public Sepolia was not used.** The two local nodes share one operator, Anvil 1.5.1 and chain ID 11155111. The test uses fresh accounts, a disposable token and a local gas payer. It exercises the contracts directly. The [browser application](../../integration/local-console/registration/lifecycle/README.md) has a separate chain-1337 exercise.

## Reproduce

Follow the [Linux setup](README.md#reproduce) for Node 24.20.0, Anvil 1.5.1, the two locked dependency installs and the pinned verifier checkout. From the repository root with `verifier_dir` still set, run

~~~sh
node release/sepolia/check.mjs
node release/sepolia/funded-rehearsal.mjs "$verifier_dir" > my-funded-run.json
~~~

The first command should report `BLOCKED`. The second starts its own loopback nodes, takes no endpoint or signing key and exits nonzero on disagreement. A fresh compile can take several minutes. Compare the account rows, counts, two denied operations and checkpoint height. The addresses, wallet domain, signed transactions, genesis allocation and their dependent hashes change on each run.

The recorded run reused compiler output from the same pinned Solidity sources and checked the four artifacts against the release hashes before deployment. The command above recompiles from source. During development an event-based receipt wait intermittently timed out after the last submitted transaction. The runner now polls for the exact receipt before asking the second node to reproduce the block.

## How to read the balances

The trial uses whole tCAW. Registration sends 1,000,000 per name from each grant to the candidate sink. Each wallet approves only its own registration and deposit. @nightjar deposits 80,000 and @daybreak deposits 65,000. Both lock 100 in stake. The sole eligible staker receives the entire staking share of each action.

| Stage | @nightjar available | Stake | Lifetime direct | Lifetime rewards | @daybreak available | Vault |
|---|---:|---:|---:|---:|---:|---:|
| Funded | 79,900 | 100 | 0 | 0 | 64,900 | 145,000 |
| First post, peer follow and peer post | 109,900 | 100 | 24,000 | 11,000 | 34,900 | 145,000 |
| NFT transfer and two rejections | 109,900 | 100 | 24,000 | 11,000 | 34,900 | 145,000 |
| Peer like and reCAW on the first post | 115,900 | 100 | 27,600 | 13,400 | 28,900 | 145,000 |
| Buyer posts, unstakes and withdraws 111,000 | 0 | 0 | 27,600 | 13,400 | 33,900 | 34,000 |
| Peer unstakes and withdraws 34,000 | 0 | 0 | 27,600 | 13,400 | 0 | 0 |

The lifetime columns include amounts already credited. Adding them to available credit would count revenue twice. The buyer receives the withdrawal in the contract wallet. No purchase price or external marketplace is involved.

## What the runner verifies

1. Check the candidate's input digests. Recompile the test token, registry, funded ledger and wallet, check the [pinned compiler outputs](funded-build.json), and compare each deployed runtime on both nodes. Only compiler-declared immutable ranges are masked for template comparison. Constructor input and deployed links, key hash and domain are checked separately.
2. Require 29 signed transactions in 29 single-transaction blocks. For each source block, check the header, recover the signer, recompute the raw transaction hash and rebuild both trie roots. Feed the exact signed bytes into a second node with no unlocked accounts and the same initial allocations. Require matching transaction and receipt bytes, state roots and block hashes. No storage snapshot is imported.
3. Check both nodes at seven account checkpoints. A seller withdrawal using the new epoch and a peer like naming the previous epoch must each revert on both chains without logs. Their simulated reasons are checked separately. The buyer signs three operations. A separate account pays the gas to relay them.
4. [Select the checkpoint](replay/selection.md) from both histories. It must be the buyer's withdrawal at block 27 with two subsequent blocks. The peer then has no residual balance or stake at the tip. The token supply never changes.

The recorded summary covers a local comparison. To check the complete transaction stream, repeat the exercise. A summary alone cannot verify a checkpoint. Agreement on these two processes cannot establish independent operation, public consensus or finality.
