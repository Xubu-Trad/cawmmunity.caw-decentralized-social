# Checking a funded deployment

The [observer](deployment.mjs) reads two RPC views against a record supplied separately by the operator. It takes no signer, key, endpoint or transaction request. **The [public candidate](../candidate.json) stays blocked.** An observer pass cannot activate it.

## What to supply

Choose the deployment record and checkpoint independently of the two RPC views. Obtain addresses, deployment transactions, runtime hashes and the wallet's public key commitment from a reviewed deployment record. Select the checkpoint at or after all four deployments. The two views should use different providers. Passing two different functions does not prove operational independence.

~~~js
import {verifyDeployment} from './deployment.mjs';

const report = await verifyDeployment({
  views: [readFirst, readSecond],
  anchors: {
    chainId: 11155111,
    checkpoint: {number, hash},
    contracts: {TestCaw, CawUsernameRegistration, FundedNames, FundedWallet},
    keyHash,
    deploymentDomain
  }
});
~~~

Each contract entry has exactly `{address, tx, block, blockHash, runtimeKeccak256}`. Use positive integer heights, Ethereum addresses and lowercase 0x-prefixed 32-byte hashes. The runtime hash covers the entire deployed code including the constructor's values. The wallet key hash is Keccak-256 of its 1,952-byte ML-DSA-65 public key. The domain is a nonzero 32-byte value selected for that wallet. The check cannot establish that another deployment has never used it.

Each view is an async function of `(method, params)` returning the JSON-RPC result. It must support `eth_chainId`, `eth_getBlockByNumber` with transaction hashes, `eth_getRawTransactionByHash`, `eth_getTransactionReceipt`, `eth_getCode` and `eth_call`. Code and call reads use EIP-1898 block hashes with `requireCanonical: true`. A provider missing historical state or these methods must fail the check. There is no fallback to latest.

## What a match means

- Both views identify chain 11155111. The observer recomputes the [Sepolia header](headers.mjs) hash at each supplied height before and after inspection. By default the checkpoint must be at most one hour old and at most 30 seconds ahead of the clock. Historical deployment headers need no freshness cutoff. Optional top-level `now`, `maxAgeSeconds` and `maxFutureSeconds` are integer seconds.
- Each deployment is a successful direct CREATE transaction of type 0, 1 or 2. The observer recovers the sender, derives the created address and checks the signed bytes, constructor encoding, transaction position and receipt fields. It requires the test reserve mint and no unexpected constructor logs.
- The [build manifest](../funded-build.json) has a separate digest in the observer. Each immutable occurrence must contain its exact expected address, key hash or domain. Only the offsets listed by the compiler are zeroed before checking the runtime template. The full runtime Keccak hash must also match the operator's record. Both views must return identical deployment and checkpoint code. The observer reads the links again through the contract getters at the checkpoint.
- A mismatch throws. The resulting report records the scope and leaves deployment disabled. The two RPC views supply transaction membership, receipts, contract calls and state. This comparison does not construct trie proofs, replay execution, establish complete ancestry through gaps, or verify consensus and finality. The [local signed execution rehearsal](../funded-rehearsal.md) checks a different property.

## Reproduce locally

Use the [Linux setup](../README.md#reproduce-the-funded-candidate) with both dependency installs, Node 24.20.0 and Anvil 1.5.1. Run from the repository root.

~~~sh
node --test release/sepolia/observer/deployment.test.mjs
node release/sepolia/observer/deployment-local.mjs "$verifier_dir" > local-observation.json
~~~

The separate [integration runner](deployment-local.mjs) starts two disposable Anvil processes on loopback. It deploys the four contracts on the first instance and submits the same signed bytes to the second instance. After one grant, the runner checks block 5. Only this test uses `localAnvil:true` to handle the fixture's artificial clock and Cancun headers. Its output contains the exact input shape under `anchors`. Those addresses and hashes are specific to that run.

For repeated local tests replace `"$verifier_dir"` with `--artifacts path/to/compiled-artifacts.json`, the JSON serialization of the [compileFunded](../../../integration/local-console/registration/lifecycle/compile.mjs) return value. Both paths verify all four compiler artifacts against the build manifest before deploying.

The recorded development checks passed 19 offline cases and the integration run using existing compiled artifacts. The latter rejected 11 changes to the observations or supplied records, including a changed immutable with a matching replacement runtime hash. Both nodes ran under one operator. The funded observer has no public deployment result.
