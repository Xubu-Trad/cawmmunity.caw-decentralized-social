# Funded usernames in the local social app

The [social portal](../SOCIAL.md) and the separate contract-wallet trial share [FundedNames](FundedNames.sol). Each ledger tracks spendable credit, staked principal and lifetime earnings by username NFT. The owner changes when the registry transfers the NFT. No ledger funds are copied between wallets. A credit deposit or withdrawal changes the holder's personal wallet balance. A username transfer leaves that balance alone.

Direct earnings and staking rewards enter spendable credit immediately. The two lifetime counters show how much the name has earned, including amounts already spent, staked or withdrawn. Adding those counters to the spendable balance would count the earnings twice. A person accepting a name inherits that history. Messages have their own [encrypted handoff](../DIRECT_HISTORY.md).

## Run the browser portal

Use Linux with Node 24.20.0 and Anvil 1.5.1 on PATH. From the repository root, use the two locked installs, then start the portal.

```sh
b=integration/local-console/registration
npm ci --prefix integration/local-console --ignore-scripts
npm ci --prefix "$b" --ignore-scripts
npm run social
```

Open [Hunter’s Journal](http://127.0.0.1:34736/#feed). Only use disposable wallets and test data. The portal runs chain 1337 with the captured CAW token code and local test balances. The original fixture deploys its seven pinned contracts first. The funded portal adds a separately compiled ledger. Its [pinned runtime](runtime.mjs) checks the expected local ledger, registry and token addresses, code hashes and ledger bindings. The funded reader only uses the new ledger's posts and payments. Earlier proof examples remain available in the separate legacy fixture via `node "$b/test-caw-runtime.mjs" --portal`.

The [seed](seed.mjs) uses the two original fixture names. The second owner of @reader01 deposits and stakes 100 test CAW. @hunter01 deposits 5,000 and spends it on a welcome post. @reader01 receives 5,000 in liquid credit and has 100 still staked. The funded ledger holds 5,100 test CAW. A newly registered name starts with zero credit. Deposit from its wallet before attempting a paid action.

For saved data, follow [the persistent portal guide](../PERSISTENCE.md) and create a new home with `--funded`. Saved homes retain their original deployment. The following test uses a private temporary folder and its own ports.

```sh
python3 integration/local-console/registration/lifecycle/test-persistent.py
```

The December 12 local check created the funded fixture at block 41. Two separate launches followed by clean shutdowns returned identical social data, including the head hash, publication, owner epoch, 100 stake and 5,000 earned credit. This check covers clean restarts of the seeded portal. It does not simulate a crash during a transfer.

## Reproduce the separate contract-wallet trial

The ML-DSA-65 wallet trial uses synthetic tCAW and an isolated Anvil chain with ID 11155111. It exercises a different wallet path from the ordinary browser signer. After the same two dependency installs, use the pinned verifier from the [rehearsal guide](../../../../release/sepolia/README.md).

```sh
b=integration/local-console/registration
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

The increase of 29,700 consisted of 27,600 in direct earnings and 2,100 in staking rewards. The main name's lifetime counters increased from 1,600 direct and 5,400 staking to 29,200 direct and 7,500 staking. They stayed there after the withdrawal and further transfers. The original wallet retained its separate 213 tCAW through the first handoff. The second name kept its 700 tCAW. Public Sepolia was not run.

## Proposed behavior under review

* A username NFT controls separate liquid credit and stake. Deposit and withdrawal are the only operations that move tokens across the vault boundary. The owner can operate the account with an ordinary address or the new ML-DSA-65 trial wallet. The existing V4 username wallet remains unchanged.
* Each action checks the name's ownership epoch. The new wallet binds signatures to the deployment domain, chain, wallet, registry, ledger, token, nonce, encoded operation and a validity window no longer than one day. It can register and transfer names. Deposit approves the exact amount. The wallet has no arbitrary call interface.
* Posts cost 5,000 tCAW. Likes cost 2,000 with 1,600 to the author account. ReCAWs cost 4,000 with 2,000 to that account. Follows cost 30,000 with 24,000 to the followed name. The balance goes to eligible stakers in cumulative integer proportions. The test uses the appendix schedule pending community agreement.
* A publication records its original controller and epoch for attribution. Future earnings go to the author **name**. A reaction must specify the intended current recipient epoch. The ledger records a post ID when publishing so new posts remain addressable beyond 256 blocks. It does not import earlier receipt-based posts. The ID is local to this contract and distinct from a transaction hash.
* A name transfer carries its credit, stake, received and outgoing follows, and reactions. Personal token balances and other names stay with their owners. No account migration or developer balance setter is needed.

## What the test exercises

The test gives the contract wallet two names and one active account. It publishes, stakes, likes, reCAWs, follows, receives a late reaction, then transfers the funded username to an ordinary account. A third participant reacts to the original post and follows the transferred name. The ordinary owner withdraws earnings and returns the NFT. A pending signed withdrawal is mined and rejected twice, both during the intervening ownership and after the original owner receives the NFT back. The test checks that no wallet nonce is consumed. The wallet then unstakes, withdraws, redeposits and transfers again. The ordinary owner publishes and withdraws using the current epoch.

At every accounting checkpoint the test compares all four names' credit and principal against both on-chain totals and the actual token balance. Both deployments retain a 32-name staking limit and exclude every name currently held by the payer. Settlement iterates over the pool and requires at least one eligible staker. These choices and the historical earnings policy require review. Local checks do not demonstrate unrestricted staking, historical data availability, key recovery, independent operation or release approval. Public website profiles have no access to this ledger.
