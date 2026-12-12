# ML-DSA-65 custody of disposable CAW

The Ethereum CAW token at 0xf3b9569F82B18aEf890De263B84189bd33EBe452 transfers from the caller or spends an allowance. Its verified ABI contains no permit, action-signature verifier or upgrade function. It inherits the security of the account or spender controlling the balance. See the [verified StandardERC20 source](https://eth.blockscout.com/address/0xf3b9569F82B18aEf890De263B84189bd33EBe452?tab=contract).

This experiment holds CAW in a contract that can only transfer it with a valid ML-DSA-65 signature. An unrelated account pays gas. The token transfer digest binds the deployment domain, chain, custody address, token, recipient, amount, sequential nonce, start and deadline. The contract has one fixed key hash and no administrator, allowance setter, upgrade or recovery mechanism. Losing the key would strand its balance. The constructor restricts this candidate to chain 1337 and the captured CAW runtime. The full verifier runs inside the EVM. Security depends on the external verifier implementation, compiler and chain.

### Deployment-bound token transfers

Use a fresh, nonzero, independently generated 32-byte identifier for each deployment and distribute the expected value alongside the custody address. Check it against the immutable deploymentDomain before authorizing a transfer. The V4 transfer format signs that identifier and both timestamps. A copied identifier or a fork that preserves the deployed contract state can preserve the same domain.

The reproduction command below starts two private nodes. Both nodes use chain ID 1337, the same custody address, public key, initial nonce, balance and recipient. A single signed transfer pays 1,000 test CAW on the intended deployment. On the other deployment the runner checks the mined rejection, empty logs, unchanged nonce and parent/block balances. A newly signed transfer for that second domain succeeds. The same nodes then host two independent username and social deployments.

### Username and social deployment domains

Registration, username NFT transfer, publication, like, reCAW and follow sign a V4 digest with the same immutable deployment identifier. Before signing, compare the expected identifier from your deployment record with `deploymentDomain()` on the custody contract. Each type string starts its fields with `bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce`. The ABI encoding places the identifier immediately after the type hash. The contract supplies it internally during verification, so the relay argument lists are unchanged. The new candidate requires fresh deployments and signatures. It rejects V3 signatures. This does not invalidate signatures on older deployments.

[The paired check](test-paired-deployments.mjs) signs each action twice, once per identifier. It compares the two deployments' addresses, registry owners and epochs, custody key, nonces, balances and action state. The same ordinary peer post is mined on both nodes. Each node independently verifies its own inclusion proof before the like and reCAW checks.

For each action the two nodes first mine the other deployment’s request. Both must revert with empty logs and unchanged custody nonces, CAW balances, fee allowances, NFT approvals, ownership and social state. The runner checks `InvalidAuthorization()` at the rejected block and checks that the intended request would succeed there. Both nodes then mine their own request and check the expected event, fee, nonce and resulting state. The accepted calldata hash on each node must equal the rejected calldata hash on its peer. The [sample run](paired-local.json) contains public fixture hashes only. Fresh keys and deployment identifiers change hashes on each run.

The separate deadline suite checks a mismatched domain on one node, a signed 86,401-second window, success at the deadline and expiry one second later. Relayers still spend native gas on mined failures. These checks depend on distinct identifiers and cannot distinguish exact state copies.

### Transfer deadline

Pass the signed start and deadline as Unix timestamps in seconds. The block timestamp must fall inside this inclusive window. A later block reverts with AuthorizationExpired before spending CAW or consuming the nonce. The candidate enforces a maximum span of 86,400 seconds. Applying these rules requires fresh custody deployments and signatures. Early cancellation remains open.

The runner first verifies the signed call while valid. It rejects a relayer-supplied deadline change, then mines the original authorization one second after expiry. It requires a failed receipt with zero logs and identical payer balance, recipient balance and nonce at the parent and mined blocks. A fresh signature at the same nonce succeeds exactly at its own deadline. The relayer pays native gas on mined failures. Username NFT and social actions enforce the same window.

### Reproduce

Use Node 24.20.0 for this replay. The shared console also supports Node 20.20.2 for its older fixtures. Native ML-DSA signing requires the Node 24 runtime used here. Install npm, Git and Anvil on PATH. From the repository root:

~~~sh
npm ci --prefix integration/local-console --ignore-scripts --no-audit --no-fund
npm ci --prefix integration/local-console/registration --ignore-scripts --no-audit --no-fund
verifier_dir=$(mktemp -d)
git clone --quiet https://github.com/skalenetwork/mldsa-solidity.git "$verifier_dir"
git -C "$verifier_dir" checkout --quiet 088fee22dcacfc788fbf79bcc1b62daf4f26a5cf
node integration/local-console/registration/quantum/test-custody.mjs "$verifier_dir"
~~~

The runner checks both imported verifier source hashes, generates a throwaway key, starts its own Anvil node, loads the hash-checked CAW runtime and initializes test balances. It transfers 1,000 test CAW into custody, uses Node crypto to sign independently encoded transfer bytes, and checks the recipient and custody balances after relay. Wrong recipient, amount, ECDSA signature, unrelated ML-DSA key and replay must fail. Gas varies with the signature.

This covers future spends of the deposited balance. Prior EOA custody, other allowances, social actions, observer checkpoints and Ethereum consensus retain their own authorization and security assumptions. The disposable portal can sign V4 token transfers for an existing custody wallet. Production use needs verifier audit, key lifecycle design and a reviewed migration.

### Username registration and transfer

The same command also deploys the community.caw username registry and two custody contracts with different ML-DSA-65 keys. Registration and NFT transfers use V4 action digests that include the deployment identifier and both timestamps. Mining exactly at the deadline is valid. Later blocks revert before consuming the custody nonce. This format requires a new deployment and fresh signatures. The first wallet signs the name, start, deadline and exact fee, approves that amount and registers atomically. The test checks the sink balance and remaining allowance. NFT transfers bind the start, deadline, registry, token ID, current ownership epoch, recipient, wallet nonce and chain. The receiver accepts safe transfers only from its selected registry. Operators must authenticate that registry when constructing the wallet.

The runner reads `ownerOf` and `authority` at both mined blocks, then simulates an onward transfer with the second key to check that the new owner can act. The NFT stays with the second wallet. Each run prints fresh local transaction hashes and both custody addresses. The relayer pays gas. No portal or public deployment is part of this test.

### Paid post after the username changes owners

The same runner funds the receiving custody wallet with 5,000 test CAW. The signed publication commits to the deployment identifier, chain, custody address, registry, posting contract, wallet nonce, username token ID, ownership epoch, exact text hash, fee, start and deadline. The relay pays gas. Authentication, fee approval, publication and settlement execute atomically.

The runner submits an old-key signature for mining before submitting the new owner's signature. It checks the failed receipt for zero logs and verifies that the wallet retained its fee and nonce. From the successful transaction hash it checks the published text, token ID and author, the settlement weights, and the CAW transfers: 5,000 from custody into the pool, then 1,250 and 3,750 to stakers with weights 1 and 3. It also compares token balances immediately before and after the block. The pool retains its staked principal. Each run prints its own transaction hashes. This tests the disposable contract route; portal signing and independent reproduction remain open.

### Like a verified post with a separate custody username

The same runner creates a third ML-DSA-65 key and registers `quantum02`. Its signature binds the deployment identifier, target post transaction hash, paying username, ownership epoch, wallet nonce, chain, registry, custody and likes contracts, the 2,000 CAW fee, start and deadline. On first use, the likes contract verifies the published post against the header of a recent single-transaction block. The contract checks the supplied staker list against the pool.

The runner refetches the mined like receipt by hash. It checks the liked post and author, both staker credit events and all three CAW transfers. Of the 2,000 test CAW, the author receives 1,600 and stakers with weights 1 and 3 receive 100 and 300. Independent balance reads at the parent and like blocks check each payment. The runner also checks the spent allowance, altered target and signature replay. Hashes are local to each disposable run.

### reCAW the same post with quantum02

After the verified like, quantum02 uses the same wallet and ML-DSA-65 key at nonce 2. The reCAW signature commits to the deployment identifier, the original post transaction hash, the registered identity and epoch, the action contract, the action type, the 4,000 CAW fee, start and deadline. The runner checks the reCAW contract's link to the likes contract where the original post author was proven. A signature made for the like domain, an altered target and a replay are rejected.

From the mined receipt the runner verifies the ReCAWed event, both Credit events and exactly three CAW transfers from quantum02: 2,000 to quantum01's author wallet, 500 to the staker with weight 1, and 1,500 to the staker with weight 3. Parent and receipt block balances are checked independently of the logs, along with the spent allowance and consumed wallet nonce. Run the same disposable command above for fresh hashes.

### Follow quantum01 with quantum02

The same command continues from the reCAW. At nonce 3, quantum02 signs the deployment identifier, the two username IDs and ownership epochs, the reviewed owner of quantum01, the follow contract, the 30,000 CAW fee, start and deadline. An independent relayer submits the transaction. The runner checks rejection of a stale target epoch, a changed recipient and a replay.

The final output identifies the receipt by hash on that run's disposable chain. The runner reads it back, checks the Followed event, both Credit events and all three CAW transfers. The followed owner receives 24,000 CAW. Stakers with weights 1 and 3 receive 1,500 and 4,500 CAW. It also checks balances before and after the block, the recorded follow, nonce and remaining allowance.

### Ownership change after signing

The runner first simulates the signed follow while the reviewed owner holds quantum01. It mines an authorized NFT transfer, then submits the original follow calldata for mining. It repeats the rejection after transferring the NFT back. Both failed receipts must have status zero and no logs. The runner compares the payer, both owners and both staker balances across each failed block, and checks allowance, nonce and follow state. A fresh signature at the new ownership epoch must complete the original 80/20 settlement. The relayer pays native gas for mined failures.

Independent review of token custody on [#59](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/59#issuecomment-7480533098) found replay across matching deployments sharing a chain ID and no expiry for unused authorizations. This ownership-epoch check covers a changed username on one deployment. See the deployment and deadline sections above for the subsequent custody candidates. Independent review and broader protocol integration remain open.

### Review and sign in the green portal

Open the local username portal and select **Review and sign a test CAW transfer**. Enter your V4 custody address, recipient, CAW amount, start and deadline in Unix seconds. Compare the displayed chain, custody address and immutable deployment identifier to your deployment record. Review the recipient, exact CAW amount, nonce, UTC start, UTC expiry and digest. Changing an input clears the review.

Use a 32-byte raw seed file for a disposable ML-DSA-65 wallet. The browser reads the file locally, checks its public key against the custody key hash and rereads the contract before signing. It compares the digest encoded from the reviewed values to the contract digest. The output is a locally verified, relayable authorization. Treat the signed output as spend authority until expiry or nonce consumption.

To reproduce the browser check, complete the installation above. Install Python Playwright and its Chromium browser, then run:

~~~sh
node integration/local-console/registration/quantum/test-custody.mjs "$verifier_dir" --browser
~~~

The runner exercises the real portal and two private nodes, checks the visible fields in Chromium, verifies the exported signature against the contract digest, then relays it and checks the recipient balance and nonce. It prints the local transaction hash. The interactive portal signs only. The runner supplies the disposable relayer.

### Social action deadlines

Publish, like, reCAW and follow use V4 action signatures. The signer includes both timestamps after the fee in each digest and the relayer supplies them immediately before the key and signature. Mining exactly at the deadline is valid. Later blocks revert before nonce consumption or fee approval. Fresh deployments and signatures are required. The local runner forks each boundary check from the same Anvil snapshot and compares CAW balances, spender allowance and custody nonce around the expired receipt.

### Maximum signed lifetime (local candidate)

All seven custody actions sign a Unix-second start and deadline. Both endpoints are inclusive. The contract rejects reversed windows and spans greater than 86,400 seconds before checking the signature or touching the nonce. A future start delays execution. The chain can enforce the execution window but cannot observe when an offline signature was created. The new digests require fresh signatures on the candidate contracts.
