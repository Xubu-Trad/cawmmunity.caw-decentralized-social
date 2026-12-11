# Continue community.caw from GitHub

Use this entry point if the original chat or workstation is unavailable. This is the public engineering handoff for the community.caw candidate. The [roadmap](ROADMAP.md) tracks the combined protocol, green portal, signed checkpoints and independent verification. Research branches build on one another. Check the base, head SHA, reviews and merge state before choosing a starting revision.

## Pick up the transfer-expiry candidate

1. Open the [expiry branch PR](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pulls?q=is%3Apr+head%3Aresearch%2Fml-dsa-transfer-expiry). Read its receipts and latest reviews. Copy the full tested commit SHA from its evidence. For a clean local reproduction, run the commands below with that SHA in place of TESTED_COMMIT.
2. Follow the prerequisites and exact install and test commands in the [custody reproduction guide](../integration/local-console/registration/quantum/README.md#reproduce). The runner starts two private Anvil nodes and generates throwaway keys. Record the Node, Anvil and verifier versions, the checked-out SHA and the exit status.
3. Compare the emitted expiry receipt, mined time and deadline. A valid signature with a modified deadline must fail validation. At deadline + 1 the original call must revert with zero logs, zero CAW movement and an unchanged nonce. At equality a newly signed transfer must pay 1,000 test CAW. Confirm the separate-domain, username and social-action regression tests finish too. Receipt hashes differ between runs.
4. Record an independent result on the expiry PR and cross-reference the original review. Include any failing step, observed values and commands. Keep local passes distinct from an independent rerun or a community acceptance decision.

~~~sh
git clone https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social.git
cd cawmmunity.caw-decentralized-social
git switch --detach TESTED_COMMIT
git rev-parse HEAD
~~~

If the review branch has been deleted, fetch the PR head by number with `git fetch origin refs/pull/NUMBER/head` before switching to the tested SHA.

## Review history and next work

- [#59 R-01](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/59#issuecomment-7480533098) independently verified a single-chain spend and documented same-chain-ID replay (F-1) and unused signatures without expiry (F-2). Its overall verdict was LIMITED_EVIDENCE with cumulative integration on HOLD.
- PRs #60–64 extended the disposable test through username registration and transfer, paid publication, likes, reCAWs and follows. [#65](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/65) recorded the stale-follow test after an NFT left and returned.
- [#66](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/66) adds an immutable deployment identifier for token transfers. The expiry branch builds on that PR. Copying the same deployment state can also copy its identifier. The new deadline bounds the time a valid token authorization can be used.
- First check both candidate PRs for independent reruns. Address actionable findings before integration. The next product step is to let the signer review the recipient, amount, deployment, nonce and absolute expiry in the green portal and verify that the displayed values match the signed bytes. Review username and social-action deadlines separately.
- Keep the experiments on disposable nodes. Mainnet migration, key rotation and recovery, verifier audit, browser signing, and public community acceptance still require separate work. Record new evidence and pending decisions here and in the roadmap as they change.

## Resume the portal transfer review

Start with the [portal review PR](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pulls?q=is%3Apr+head%3Aresearch%2Fml-dsa-portal-review) for its tested commit. Use the clean-checkout procedure above with that revision and run the [browser reproduction](../integration/local-console/registration/quantum/README.md#review-and-sign-in-the-green-portal). Record the independently observed fields, digest, receipt, recipient balance change and nonce. Check #66 and #67 for reviewer findings before integrating their dependent work.
