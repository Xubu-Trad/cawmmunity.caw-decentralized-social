# Sepolia preparation

**BLOCKED** · Ethereum Sepolia · chain 11155111 (`0xaa36a7`)

The [candidate](candidate.json) records a proposed target and the local research inputs a reviewer can inspect today. No Sepolia build, test token, contract address, checkpoint or transaction is attested here. The checker has no RPC client, signer, deployment routine or activation flag. The [static alpha](../../public/deployment.json) retains its own simulation settings.

| Proposed host | Role |
| --- | --- |
| `cawmmunity.tech` | Public site |
| `cawmmunity.codes` | Documentation and reproduction instructions |
| `testnet.cawmmunity.tech` | Planned testnet interface, blocked |

These names express publication plans only. Anyone can run the checks without DNS, a hosted site, a wallet or an operator account.

## Rehearse registration locally

Use the pinned dependencies in the [custody guide](../../integration/local-console/registration/quantum/README.md#reproduce), Node 24.20.0 and Anvil 1.5.1. Run from the repository root with no arguments.

~~~sh
node integration/local-console/registration/sepolia/test-registration.mjs
~~~

The [runner](../../integration/local-console/registration/sepolia/test-registration.mjs) starts its own loopback chain using Sepolia's numeric ID, 11155111. Two disposable accounts deploy a [fixed-supply test token](../../integration/local-console/registration/sepolia/TestCaw.sol) and the generic username registry, then approve and register `hunter01`. It checks four receipts, NFT ownership, the 1,000,000 tCAW sink payment, zero remaining allowance and unchanged 2,000,000 tCAW supply. The test issues its entire supply through the constructor. The two amounts are fixture values only.

Public Sepolia remains **NOT RUN**. The test uses no public RPC or injected balances. It does not validate a public token choice, the captured-runtime registry variant, the social contracts or custody on Sepolia. See also the [two-deployment custody results](../../integration/local-console/registration/quantum/paired-local.json) for chain 1337 and the [two independent website packages](../../sites/README.md).

## Repeat the offline check

Use an intact checkout of the reviewed commit and Node 24.20.0. From the repository root, run the following commands. They use built-in Node modules and repository files only.

~~~sh
git rev-parse HEAD
node --version
node --test release/sepolia/check.test.mjs
node release/sepolia/check.mjs
node release/sepolia/check.mjs --require-ready
~~~

| Exit | Meaning |
| --- | --- |
| 0 | The default check found an intact, blocked plan. |
| 1 | Invalid arguments, malformed plan, missing inputs or inconsistent evidence. Stop. |
| 2 | The readiness check found an intact plan with outstanding blockers. Stop. |

**The last command must fail with exit 2.** Version 1 rejects even plausible addresses, hashes and partially filled records. It also rejects unknown keys, duplicate JSON names and any enabled transport or signing option. A future evidence format needs separate review.

Compare your Git commit, `candidateSha256`, 17 file checks, token runtime hash and blockers with another reviewer over a channel you choose. SHA-256 covers the exact retained bytes, including line endings preserved by [the repository attributes](../../.gitattributes). The checker trusts your copy of the code and pins. Review changes to both before relying on a new report.

The checker recalculates Ethereum Keccak-256 over the token code in the [retained capture](../../reference/fixtures/caw-token-publicnode.json) and compares it with the disposable runtime and [compilation record](../../experiments/token-source/compilation-review.json). That record reports an executable match after supplying the observed immutable value. Metadata still differs and the exact unpatched match remains **false**. This check does not recompile Solidity, authenticate a chain or establish Sepolia runtime hashes.

For a separate execution run, follow the [local V4 reproduction](../../integration/local-console/registration/quantum/README.md#reproduce) with its pinned verifier, package locks and disposable Anvil nodes. Keep those results labeled chain 1337.

## What blocks a testnet build

1. **Local contracts.** [Posts](../../integration/local-console/registration/StakedNamePosts.sol), [likes](../../integration/local-console/registration/PaidLikes.sol), [reCAWs](../../integration/local-console/registration/PaidReCAWs.sol), [follows](../../integration/local-console/registration/PaidFollows.sol) and [base custody](../../integration/local-console/registration/quantum/CawPostQuantumCustody.sol) require chain 1337. [Username custody](../../integration/local-console/registration/quantum/CawUsernameCustody.sol) inherits that check. Preserve these fixtures. A separately reviewed testnet build must bind its own network, token and dependencies.
2. **Token and balances.** The local runner injects captured code and writes test balances. Custody and the [account vault](../../experiments/account-authority/CawAccountCustodyProbe.sol) assume a fixed token address. The [registry](../../integration/local-console/registration/CawUsernameRegistration.sol) checks a specific runtime. Choose a clearly labeled test-only token and document its source, decimals, supply, allocation, distribution, privileges and runtime. Exclude mainnet funds and local balance overrides.
3. **Settlement.** The initial like proof requires a recent single-transaction post block. Demonstrate transaction and receipt inclusion in ordinary multi-transaction blocks before relying on this path. Test reCAWs that reuse the proof, the 32-member pool limit, fee splits, allowances and withdrawals. Show all recipients, token debits and native gas costs before approval. Preserve the open [registration sink decision](../../docs/C001_REGISTRATION_DECISION_PACKET.md).
4. **Independent review.** Document exact compiler settings, locked dependencies, verifier revision, constructor inputs and expected runtimes. Review authority over supplies, upgrades, user funds, relayers and hosting. Record community decisions and obtain explicit approval for the exact proposed testnet operation before any public transaction.

## Evidence for a future review

Keep all Sepolia evidence fields `null` in this plan. A separate review packet should include the following material.

- **Each contract** needs its creation transaction, successful receipt, block hash, address and Keccak-256 of the deployed runtime including immutables. Check the registry, token, pool, reactions and vault links against the constructor records. The vault and the two V4 custody roles are distinct.
- **Each custody deployment** needs a fresh, independently generated, nonzero 32-byte identifier. Obtain the expected value separately and compare it with the immutable `deploymentDomain()`, key hash, chain, contract address and action terms before signing. A DNS name cannot supply this identifier. An exact state copy can preserve it. Recheck nonce, ownership epoch where applicable, signed start and deadline, and the inclusive maximum span of 86,400 seconds. Require fresh signatures for new deployments.
- **Independent operators** should select their own node and checkpoint source, compare canonical block hashes and runtime bytes, reproduce balances, logs and failed calls, then repeat recovery without the proposed hosts or the original relayer. Retain failures and missing history alongside successes. Share the reviewed commit, build hashes, public evidence and limitations. Keep private keys, seed files and unspent authorizations out of the packet.

Independent reproduction, public acceptance and any production decision remain separate from this offline result.
