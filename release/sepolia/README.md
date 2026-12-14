# Funded usernames · Sepolia rehearsal

**Public Sepolia is BLOCKED.** The [version 3 candidate](candidate.json) packages the funded account, wallet and browser sources for local review. It provides no public RPC endpoint, signer, contract address or activation switch. A local node using chain ID 11155111 cannot establish a public checkpoint.

| Host | Purpose |
| --- | --- |
| `cawmmunity.tech` | Hosted Journal, public boards and fee calculator. Website accounts and posts use the hosting database. |
| `cawmmunity.codes` | Developer guide, local receipt file checker, opt-in Sepolia header comparison and verified account reader |
| `testnet.cawmmunity.tech` | Proposed application host, unconfigured |

Neither [site package](../../sites/README.md) needs wallet access. Reproduction works independently of both hosts.

## Independent review · 13 December 2026

Start with the [unified package and reproduction checklist](review/README.md). It binds the proposed [trial rules](review/rules-v1.md), four [contract builds](review/contracts.md), browser transaction checks and [staged evidence requirements](review/stages.md). The [three-person acceptance exercise](review/acceptance.md) has **0/12 public checks run**. Earlier reproductions at `bcc12d85` remain separate.

In the funded local app, open **Verified local change** beneath a receipt. The browser reconstructs the two block commitments and checks ownership, credit, stake and both earnings counters against the parent and child state roots. To recheck without another signature use **Username account → Check a past account change**. The public verifier requires independently selected deployment information and finality evidence. Public transactions are disabled.

## Reader progress · 13 December 2026

The [independent funded account review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) targets `bcc12d85cbf25e247ce39b58ae5bcf39ae42afaa`. Keep that checkout separate from this [read-only observer](observer/README.md). The new reader can compare two live sources and check a separately supplied deployment record. The four-contract comparison has been exercised on two local nodes only. No addresses have been approved for public use. Header agreement cannot resolve which issuer to trust, prove finality or enable the app.

The [browser review package](browser/review.md) now binds the production reader to its source, adapter, recorded rejection tests and site outputs. Independent reproduction is pending. The [separate Sepolia replay](replay/FINALIZED.md) matched 228 receipts across two finalized public blocks relative to a supplied beacon root. These were public testnet transactions. The funded CAW contracts still need approved deployment information and an independently reproduced account journey. The blocked release gate is unchanged.

## What changed

The [receipt-to-account check](replay/FINALIZED.md#follow-a-username-through-a-receipt) now verifies a name at both sides of an isolated action. It binds the transfer, ownership epoch, available credit, stake and both earnings counters. Two local nodes reproduced the CAW actions. The separate public Sepolia check authenticated transaction sender balance and nonce changes plus beacon storage. CAW deployment records are still unavailable on the public network.

The proposed deployment has four contracts. Deploy **TestCaw**, then **CawUsernameRegistration** with the test token, then **FundedNames** with that registry. Each **FundedWallet** binds its public key and fresh deployment domain to the selected ledger. Funded operations use `FundedNameTrialV1`. The inherited token transfer uses `CommunityCawTransferV4`. The maximum authorization window is one day.

The ledger records a post's author when it publishes the post. It credits later reactions to the same NFT account while preserving the historical writer. The account carries its liquid credit, staked principal and lifetime earnings through a sale. The earnings are already included in credit until spent, staked or withdrawn. Counting them a second time overstates the account.

All names held by the payer are excluded from staking rewards. A payment needs eligible stake. The weighted tree keeps the exact total in raw units, carrying division remainders until a weight change. Rounding can give an individual name a few different raw units from one direct proportional division. The [42-name exercise](../../integration/local-console/registration/lifecycle/README.md#reproduce-the-larger-pool) runs on the separate 1337 fixture. The browser reader still caps history at 64 profiles, 64 publications and reCAWs combined, and 512 funded actions.

| Exercise | What to inspect | Boundary |
| --- | --- | --- |
| [Funded handoff and replay](funded-rehearsal.mjs) | Two names fund and stake. One transfers to an ML-DSA-65 wallet. Check post-sale earnings, rejection of the seller's withdrawal and the stale target epoch, and final withdrawals on both nodes. | Two local Anvil processes under one operator, chain 11155111 and tCAW. |
| [Browser handoff](../../integration/local-console/registration/test-funded-browser.py) | Three browser profiles register, fund, post, react and transfer the name on desktop and touch viewports. | Local Anvil 1337 with captured CAW code, disposable signing accounts and a different runtime. |
| [Website](../../sites/README.md) | Community posting, photos and profile feedback. | A website handle grants no NFT or wallet authority. |

The browser still needs a public network adapter and independently verified deployment information. Keep its local network checks intact. The [static preview](../../public/deployment.json) and hosted Journal do not sign for either chain.

## Reproduce the funded candidate

Start from the reviewed commit on Linux with Node 24.20.0 and Anvil 1.5.1. The console, registration and browser lockfiles pin the compiler and libraries. Use a fresh directory for the external verifier. The harness verifies both imported verifier source hashes before compilation. It starts its own loopback node, uses temporary accounts and takes no private key or remote RPC arguments.

~~~sh
git rev-parse HEAD
node --version
anvil --version
node --test release/sepolia/check.test.mjs
node release/sepolia/check.mjs
b=integration/local-console/registration
npm ci --prefix integration/local-console --ignore-scripts
npm ci --prefix "$b" --ignore-scripts
npm ci --prefix release/sepolia/browser --ignore-scripts
verifier_dir=$(mktemp -d)
git clone --quiet https://github.com/skalenetwork/mldsa-solidity.git "$verifier_dir"
git -C "$verifier_dir" checkout --quiet 088fee22dcacfc788fbf79bcc1b62daf4f26a5cf
node release/sepolia/funded-rehearsal.mjs "$verifier_dir" > funded-run.json
~~~

The [source gate](check.mjs) checks 27 shared and legacy inputs plus [121 funded inputs](funded-inputs.json). The second list covers the contract, local runtime, reader, signing interface, browser application code, styles and rehearsal scripts. Artwork and installed package files are outside this list. Use the locked installs and a checkout preserving LF line endings. Record the reported candidate SHA-256 alongside the Git revision.

The rehearsal calls [the compiler checker](funded-build.mjs) before starting the chains. To check the compiler alone, run `node release/sepolia/funded-build.mjs "$verifier_dir"`. For each of the four contracts, compare SHA-256 over the raw creation bytes without constructor arguments, the zero-filled runtime template and the compact JSON ABI. Check every immutable offset and length against [the build record](funded-build.json). The rehearsal separately inspects deployed code and constructor bindings. The source gate alone never marks compiler outputs as verified.

Use Python Playwright with Chromium installed for the separate local browser test. Each command starts its own disposable fixture.

~~~sh
node "$b/lifecycle/test-many.mjs" --turnover
python3 "$b/test-funded-browser.py" --separate-relay
~~~

For maintainers preparing a **new** revision, `node release/sepolia/funded-inputs.mjs --refresh` updates the funded input list and its digest in the candidate. Inspect each changed file and both JSON diffs. This does not regenerate compiler evidence. Reviewers reproducing an existing build should stop at a mismatch and keep the error.

## Earlier split-contract rehearsal

The commands below reproduce earlier evidence using the same dependencies. The separate publishing pool, likes, reCAWs, follows, vault and custody paths remain available for comparison. The 32-member limit and 256-block first recognition window described here apply to those earlier contracts only.

~~~sh
node "$b/sepolia/test-registration.mjs"
node "$b/sepolia/test-post-inclusion.mjs"
node "$b/sepolia/social-build.mjs" "$verifier_dir" > standard-inputs.json
node "$b/sepolia/test-social.mjs" "$verifier_dir" > social-run.json
~~~

The [compiler profile](../../integration/local-console/registration/sepolia/social-build.mjs) keeps the saved chain-1337 sources and runtime pins intact. Its two standalone Solidity standard JSON inputs are `token` and `social`. Inspect the generated sources before relying on the build. Each source substitution must match exactly once. The profile sets chain 11155111, substitutes the test token runtime pin, takes the token from the selected registry or transfer-custody constructor, and compiles the vault under 0.8.30. It uses Cancun, 200 optimizer runs, metadata bytecode hash disabled, and via-IR for social contracts only. It recompiles without a file callback and compares creation code. No installed code or token storage is overwritten.

Compare the two input hashes, token bytecode hashes, events, value deltas and assertions with [one disposable run](social-local.json). Hash each input's compact JSON.stringify bytes in the original key order with SHA-256. Fresh accounts, deployment identifiers, addresses, immutable values, dates and transaction hashes will vary. The harness checks deployed code against compiler templates outside declared immutable ranges and checks constructor links separately. A matching runtime cannot distinguish two deployments of identical code. Verify addresses, constructor inputs and a trusted chain checkpoint independently.

### Earlier results

- The [test-only asset](../../integration/local-console/registration/sepolia/TOKEN.md) has 18 decimals, a fixed reserve, no privileged minter and at most 10,000 one-time grants of 2 trillion tCAW per address. It has no redemption rights. One person may claim through many addresses. A [separate rehearsal](../../integration/local-console/registration/sepolia/registration-local.json) checked the chain restriction, a repeated claim, registration, NFT ownership, fee destination and exact approval.
- The [proof suite](../../integration/local-console/registration/sepolia/POST_INCLUSION.md) covered singleton and two-transaction blocks and ten posts across a block of 258 transactions. It used a mock publisher. [Results](inclusion-local.json) include 15 rejected contract cases and four builder rejections. First recognition needs a canonical header within 256 blocks, both inclusion paths at the same index and one successful publication by the selected pool. The builder needs raw transactions and receipts. After recognition, both like and reCAW can read the stored author.
- The [integrated run](../../integration/local-console/registration/sepolia/test-social.mjs) used the real staking publisher in the middle of a three-transaction block. It rejected the wrong index before recording the author. A separate gas payer relayed ML-DSA-65 transfer, registration, publication, like, reCAW, follow and username transfer. It checked exact tCAW deltas, native gas, zero residual approvals, retained social state, and six username-custody nonces. Another name carried 1,700 tCAW of vault credit through transfer. Former-owner and stale-epoch calls failed in simulation before the new owner's mined withdrawal. The full pool paid 32 members, refused a 33rd and reused a released slot.
- The [paired V4 regression](../../integration/local-console/registration/quantum/paired-local.json) covers two local chain-1337 deployments with distinct immutable identifiers. Deploy fresh custody instances with independent nonzero domains. Reusing all signed context on a clone can preserve authorizations.

### Check an earlier post offline

The [checkpoint walkthrough](MIXED_POST_CHECKPOINT.md) includes a second local deployment and its signed three-transaction block. It can be checked after the node stops. Verify the later checkpoint and contract addresses separately before relying on another operator's packet. That offline example checks inclusion and accounting only.

The [two-node rehearsal](replay/README.md) selects a checkpoint directly from two local histories and re-executes the signed transaction stream from genesis. Both nodes matched through 132 blocks and the reader verified the post against block 130. Both ran under one operator using Anvil. Public deployment still requires independently operated checks, public checkpoint selection and verification of canonical execution and finality.

## Manifesto questions

The test pays 5,000 tCAW for a post, 2,000 for a like, 4,000 for a reCAW and 30,000 for a follow. The post fee goes to eligible stakers. This implementation uses the appendix splits for likes (1,600 author and 400 stakers) and reCAWs (2,000 each). Following pays 24,000 to the target and 6,000 to stakers. The main text and appendix differ on reactions. The [registration sink](../../docs/C001_REGISTRATION_DECISION_PACKET.md) leaves total supply unchanged. Neither burn semantics nor the reaction split is settled by a local pass. Expose destinations, exact approvals, tCAW costs and native gas before public signing.

## Release gate

~~~sh
node --test release/sepolia/check.test.mjs
node release/sepolia/check.mjs
node release/sepolia/check.mjs --require-ready
~~~

The default checker returns 0 only for the expected blocked plan and 132 matching input hashes. Invalid input returns 1. The readiness command must return 2. The historical captured CAW source mismatch remains recorded. It is separate from the reproducible tCAW build.

Before a public trial, review this compiler profile, verifier, test asset and constructor bindings. Connect the public client to a reviewed deployment record, show all payment terms and prove it can select and verify canonical history. Resolve the public decisions. Require independent reproduction and approval of the proposed deployment before broadcasting. Record creation receipts, addresses, constructor arguments, immutable domains, runtime hashes and independently selected checkpoints. Repeat history recovery with another operator. No public transactions, public DM recovery, independent consensus or production readiness are claimed.
