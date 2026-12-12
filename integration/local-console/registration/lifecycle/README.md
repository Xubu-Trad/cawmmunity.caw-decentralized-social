# Funded username trial

This is a separate local experiment for the account question in the December 12 review. It uses an ephemeral Anvil chain, synthetic tCAW and freshly generated keys. It does not change the release manifest, existing social contracts, live sites or public Sepolia state.

## Reproduce

Use Linux with Node 24.20.0 and Anvil 1.5.1 on PATH. From the repository root, install the pinned dependencies and verifier as in the [rehearsal guide](../../../../release/sepolia/README.md).

```sh
b=integration/local-console/registration
npm ci --prefix integration/local-console --ignore-scripts
npm ci --prefix "$b" --ignore-scripts
verifier_dir=$(mktemp -d)
git clone --quiet https://github.com/skalenetwork/mldsa-solidity.git "$verifier_dir"
git -C "$verifier_dir" checkout --quiet 088fee22dcacfc788fbf79bcc1b62daf4f26a5cf
node "$b/lifecycle/test-funded.mjs" "$verifier_dir"
```

The command accepts only a verifier source directory. It checks the rehearsal compiler inputs and imported verifier hashes, then builds two new contracts. The compiler reuses the published UTF-8 validator from StakedNamePosts. The test starts and stops its own local chain with ID 11155111. A successful run prints accounting checkpoints and a final PASS. No RPC URL, credentials or live accounts are required.

## Observed local run on December 12, 2026

Node 24.20.0 and Anvil 1.5.1 completed 42 successful transactions, including 13 signed wallet operations, plus two mined stale-authorization reverts. The seven reconciliations below use whole tCAW. The harness checks the exact 18-decimal raw amounts. Each invocation generates fresh keys and addresses.

| Checkpoint | Main credit | Main stake | Second name credit | Vault token balance across all four names |
| --- | ---: | ---: | ---: | ---: |
| Funded | 99,900 | 100 | 700 | 300,700 |
| Before transfer | 65,900 | 100 | 700 | 300,700 |
| Inherited | 65,900 | 100 | 700 | 300,700 |
| Later reactions and follow | 95,600 | 100 | 700 | 300,700 |
| Returned after withdrawal | 66,000 | 100 | 700 | 271,100 |
| Wallet unstakes and withdraws | 0 | 0 | 700 | 205,000 |
| Redeposit, transfer, post and withdrawal | 0 | 0 | 700 | 210,000 |

The increase of 29,700 consisted of 27,600 in direct earnings and 2,100 in staking rewards. The original wallet retained its separate 213 tCAW through the first handoff. The second name kept its 700 tCAW. Public Sepolia was not run.

## Proposed behavior under review

* A username NFT controls separate liquid credit and stake. Deposit and withdrawal are the only operations that move tokens across the vault boundary. The owner can operate the account with an ordinary address or the new ML-DSA-65 trial wallet. The existing V4 username wallet remains unchanged.
* Each action checks the name's ownership epoch. The new wallet binds signatures to the deployment domain, chain, wallet, registry, ledger, token, nonce, encoded operation and a validity window no longer than one day. It can register and transfer names. Deposit approves the exact amount. The wallet has no arbitrary call interface.
* Posts cost 5,000 tCAW. Likes cost 2,000 with 1,600 to the author account. ReCAWs cost 4,000 with 2,000 to that account. Follows cost 30,000 with 24,000 to the followed name. The balance goes to eligible stakers in cumulative integer proportions. The test uses the appendix schedule pending community agreement.
* A publication records its original controller and epoch for attribution. Future earnings go to the author **name**. A reaction must specify the intended current recipient epoch. The ledger records a post ID when publishing so new posts remain addressable beyond 256 blocks. It does not import earlier receipt-based posts. The ID is local to this contract and distinct from a transaction hash.
* A name transfer carries its credit, stake, received and outgoing follows, and reactions. Personal token balances and other names stay with their owners. No account migration or developer balance setter is needed.

## What the test exercises

The test gives the contract wallet two names and one active account. It publishes, stakes, likes, reCAWs, follows, receives a late reaction, then transfers the funded username to an ordinary account. A third participant reacts to the original post and follows the transferred name. The ordinary owner withdraws earnings and returns the NFT. A pending signed withdrawal is mined and rejected twice, both during the intervening ownership and after the original owner receives the NFT back. The test checks that no wallet nonce is consumed. The wallet then unstakes, withdraws, redeposits and transfers again. The ordinary owner publishes and withdraws using the current epoch.

At every accounting checkpoint the test compares all four names' credit and principal against both on-chain totals and the actual token balance. The test deliberately retains a 32-name staking limit and excludes every name currently held by the payer. Settlement iterates over the pool. These choices and the historical earnings policy require review. This experiment does not demonstrate unrestricted staking, historical data availability, key recovery, independent operation, UI integration or release approval.
