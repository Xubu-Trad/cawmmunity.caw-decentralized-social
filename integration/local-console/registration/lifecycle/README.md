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

For saved data, follow [the persistent portal guide](../PERSISTENCE.md) and create a new home with `--funded`. The ledger runtime changed with the staking pool. Use the [previous checkout](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/3941f923a42c461bdee2eb02f3e037956409c7f1) for a funded home created by that version. The new runtime check refuses the earlier ledger. No automatic migration occurs. The following test uses a private temporary folder and its own ports.

```sh
python3 integration/local-console/registration/lifecycle/test-persistent.py
```

The December 12 local check created the funded fixture at block 41. Two separate launches followed by clean shutdowns returned identical social data, including the head hash, publication, owner epoch, 100 stake and 5,000 earned credit. This check covers clean restarts of the seeded portal. It does not simulate a crash during a transfer.

## How staking scales

The funded ledger stores the weights of active names in a binary tree. A fee credits the root once. The wallet's `credit` and `stakingEarned` views include the unclaimed share along each name's path. No claim transaction is required. Ownership changes immediately carry these pending shares with the NFT. A change in weight settles the old path first. When a name exits, its slot can be reused only after settling the old and replacement members.

Each branch divides integer units between its two children by weight. The left side receives the quotient and the right receives the balance, so every raw unit stays assigned. The division remainder carries into the next split while the weights are stable. A weight change starts a new rounding period on affected paths. This can assign the last raw units differently from the former single running sum. The [local reader](reader.mjs) independently computes every recipient's share from each signed action, then checks the reconstructed credit and lifetime totals against contract state and vault backing.

All names owned by the payer are excluded. Single-name payments require work along at most one tree path. For a wallet with several names, the portal submits `executeWithNames` with strictly sorted NFT IDs. The registry verifies the owner's exact NFT count and ownership of every listed name before payment. For a wallet holding k names, the work is proportional to k plus a tree path for each owned stake. Older multi-name callers of plain `execute` can still pay through a compatibility scan over the pool. A very large set of names in one wallet or a very large compatibility scan can exceed a block's gas limit.

The local portal retains separate verification limits of 64 profiles, 256 registry transfers, 512 funded actions and 64 posts or reCAWs. The funded contract has no fixed member count. Deposits bound total liquid credit plus principal to 2¹²⁸ − 1 raw units. The entire test supply fits. With both rewards and weights bounded by this value, a 256-bit multiplication plus the carried remainder fits even as balances recirculate. Lifetime counters use 256 bits. Changes of NFT owner alone never move a leaf or reset rounding.

## Reproduce the larger pool

From the registration directory, use local Anvil and the same dependencies as above.

```sh
node test-funded-actions.mjs
node lifecycle/test-many.mjs
node lifecycle/test-many.mjs --turnover
```

The larger fixture uses extra test tokens on a fresh chain. The first command checks the receipt and runtime boundaries. The second checks 42 staked names, including two held by the paying wallet. The third repeats the same flow and then moves an earning name between the payer and another wallet eight times. It checks the balances at each transfer, the old owner's rejection, the old authorization after the original owner returns, and the exclusion of exactly the names owned by the payer. A separate leaf changes stake by a single raw unit in each round.

On December 12 the 40 eligible names shared the fees with weights of 50, 100 and 150. Before and after sale, the 42nd stake held 120,785 available and 100 staked test CAW, with lifetime earnings of 25,600 direct and 285 staking. Two former-owner withdrawals reverted on chain. A reCAW of a pre-sale post earned the name another 2,050. The buyer unstaked and withdrew 122,935. After an uneven split and removal and re-entry of an interior leaf, the ordinary social reader replayed the ledger at block 346. Vault backing of 3,982,165 matched 3,978,065 in liquid credit plus 4,100 in principal.

Publishing used 210,318 gas with three names and 286,608 with 42 in the observed run. These are two examples with different tree depths and prior storage state. They do not establish a throughput limit or a production fee.

The turnover run reached block 370 and ownership epoch 9. Across eight more publications, the rotating name earned 256.41025641025641026 test CAW during its four eligible rounds and zero during the four excluded rounds. Each round allocated exactly 5,000 test CAW. The checks allowed a difference of up to six raw units per eligible name relative to a single proportional division, reflecting the six levels of integer splits in that fixture. That tolerance applies to the individual shares. The sum and backing checks require exact equality. The reader reconstructed the same balances and owner.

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
* Posts cost 5,000 tCAW. Likes cost 2,000 with 1,600 to the author account. ReCAWs cost 4,000 with 2,000 to that account. Follows cost 30,000 with 24,000 to the followed name. The balance goes to eligible stakers in weighted integer shares. The test uses the appendix schedule pending community agreement.
* A publication records its original controller and epoch for attribution. Future earnings go to the author **name**. A reaction must specify the intended current recipient epoch. The ledger records a post ID when publishing so new posts remain addressable beyond 256 blocks. It does not import earlier receipt-based posts. The ID is local to this contract and distinct from a transaction hash.
* A name transfer carries its credit, stake, received and outgoing follows, and reactions. Personal token balances and other names stay with their owners. No account migration or developer balance setter is needed.

## What the test exercises

The test gives the contract wallet two names and one active account. It publishes, stakes, likes, reCAWs, follows, receives a late reaction, then transfers the funded username to an ordinary account. A third participant reacts to the original post and follows the transferred name. The ordinary owner withdraws earnings and returns the NFT. A pending signed withdrawal is mined and rejected twice, both during the intervening ownership and after the original owner receives the NFT back. The test checks that no wallet nonce is consumed. The wallet then unstakes, withdraws, redeposits and transfers again. The ordinary owner publishes and withdraws using the current epoch.

At every accounting checkpoint the test compares all four names' credit and principal against both on-chain totals and the actual token balance. Both deployments require at least one eligible staker. The fee and rounding policies and the treatment of later earnings require review. Local checks do not demonstrate unrestricted throughput, historical data availability, key recovery, independent operation or release approval. Public website profiles have no access to this ledger.
