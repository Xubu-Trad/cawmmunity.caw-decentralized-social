# Sepolia social rehearsal

**Local rehearsal passed. Public Sepolia is BLOCKED.** The [offline plan](candidate.json) has no RPC endpoint, signer, public deployment or activation switch. Local receipts from Anvil with chain ID 11155111 do not establish a public checkpoint. The [browser simulation](../../public/deployment.json) remains separate.

| Host | Purpose |
| --- | --- |
| `cawmmunity.tech` | Public project home and interactive fee calculator |
| `cawmmunity.codes` | Developer guide and local receipt file checker |
| `testnet.cawmmunity.tech` | Proposed application host, unconfigured |

Neither [site package](../../sites/README.md) needs wallet access. Reproduction works independently of both hosts.

## Reproduce

Start from the reviewed commit on Linux with Node 24.20.0 and Anvil 1.5.1. The two lockfiles pin the compiler and libraries. Use a fresh directory for the external verifier. The harness verifies both imported verifier source hashes before compilation. It starts its own loopback node, uses temporary accounts and takes no private key or remote RPC arguments.

~~~sh
git rev-parse HEAD
node --version
anvil --version
b=integration/local-console/registration
npm ci --prefix integration/local-console --ignore-scripts
npm ci --prefix "$b" --ignore-scripts
verifier_dir=$(mktemp -d)
git clone --quiet https://github.com/skalenetwork/mldsa-solidity.git "$verifier_dir"
git -C "$verifier_dir" checkout --quiet 088fee22dcacfc788fbf79bcc1b62daf4f26a5cf
node "$b/sepolia/test-registration.mjs"
node "$b/sepolia/test-post-inclusion.mjs"
node "$b/sepolia/social-build.mjs" "$verifier_dir" > standard-inputs.json
node "$b/sepolia/test-social.mjs" "$verifier_dir" > social-run.json
~~~

The [compiler profile](../../integration/local-console/registration/sepolia/social-build.mjs) keeps the saved chain-1337 sources and runtime pins intact. Its two standalone Solidity standard JSON inputs are `token` and `social`. Inspect the generated sources before relying on the build. Each source substitution must match exactly once. The profile sets chain 11155111, substitutes the test token runtime pin, takes the token from the selected registry or transfer-custody constructor, and compiles the vault under 0.8.30. It uses Cancun, 200 optimizer runs, metadata bytecode hash disabled, and via-IR for social contracts only. It recompiles without a file callback and compares creation code. No installed code or token storage is overwritten.

Compare the two input hashes, token bytecode hashes, events, value deltas and assertions with [one disposable run](social-local.json). Hash each input's compact JSON.stringify bytes in the original key order with SHA-256. Fresh accounts, deployment identifiers, addresses, immutable values, dates and transaction hashes will vary. The harness checks deployed code against compiler templates outside declared immutable ranges and checks constructor links separately. A matching runtime cannot distinguish two deployments of identical code. Verify addresses, constructor inputs and a trusted chain checkpoint independently.

## What ran

- The [test-only asset](../../integration/local-console/registration/sepolia/TOKEN.md) has 18 decimals, a fixed reserve, no privileged minter and at most 10,000 one-time grants of 2 trillion tCAW per address. It has no redemption rights. One person may claim through many addresses. A [separate rehearsal](../../integration/local-console/registration/sepolia/registration-local.json) checked the chain restriction, a repeated claim, registration, NFT ownership, fee destination and exact approval.
- The [proof suite](../../integration/local-console/registration/sepolia/POST_INCLUSION.md) covered singleton and two-transaction blocks and ten posts across a block of 258 transactions. It used a mock publisher. [Results](inclusion-local.json) include 15 rejected contract cases and four builder rejections. First recognition needs a canonical header within 256 blocks, both inclusion paths at the same index and one successful publication by the selected pool. The builder needs raw transactions and receipts. After recognition, both like and reCAW can read the stored author.
- The [integrated run](../../integration/local-console/registration/sepolia/test-social.mjs) used the real staking publisher in the middle of a three-transaction block. It rejected the wrong index before recording the author. A separate gas payer relayed ML-DSA-65 transfer, registration, publication, like, reCAW, follow and username transfer. It checked exact tCAW deltas, native gas, zero residual approvals, retained social state, and six username-custody nonces. Another name carried 1,700 tCAW of vault credit through transfer. Former-owner and stale-epoch calls failed in simulation before the new owner's mined withdrawal. The full pool paid 32 members, refused a 33rd and reused a released slot.
- The [paired V4 regression](../../integration/local-console/registration/quantum/paired-local.json) covers two local chain-1337 deployments with distinct immutable identifiers. Deploy fresh custody instances with independent nonzero domains. Reusing all signed context on a clone can preserve authorizations.

## Check a post offline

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

The default checker returns 0 only for the expected blocked plan and 27 matching input hashes. Invalid input returns 1. The readiness command must return 2. The historical captured CAW source mismatch remains recorded. It is separate from the reproducible tCAW build.

Before a public trial, review this compiler profile, verifier, test asset and constructor bindings. Connect the public client to a reviewed deployment record, show all payment terms and prove it can select and verify canonical history. Resolve the public decisions. Require independent reproduction and approval of the proposed deployment before broadcasting. Record creation receipts, addresses, constructor arguments, immutable domains, runtime hashes and independently selected checkpoints. Repeat history recovery with another operator. No public transactions, public DM recovery, independent consensus or production readiness are claimed.
