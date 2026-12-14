# Funded contract review · Ethereum Sepolia

**Deployment is blocked.** [The compiler record](contracts.json) describes four proposed tCAW contracts. It contains no approved public addresses, deployed runtime hashes or wallet identity. A successful rebuild answers one question. Can another builder reproduce the same compiler inputs, bytecode, ABI and immutable layout?

## Reproduce offline

Use a clean checkout of the exact review commit with LF line endings. Follow [the locked dependency and verifier setup](../README.md#reproduce-the-funded-candidate) through the verifier checkout. Record the commit independently. The verifier revision in the record identifies the intended upstream checkout. The compiler checks the contents of the two imported verifier files. It does not attest the checkout's Git history.

After setup, disconnect from the network. Run from the repository root with Node 24.20.0. No chain, signer, RPC URL or key is needed.

~~~sh
node --test release/sepolia/review/contracts.test.mjs
node release/sepolia/review/contracts.mjs "$verifier_dir"
~~~

The first command checks record structure and rejection cases. The second recompiles and compares every byte against the committed JSON, including formatting. Record the SHA-256 printed by the second command. For a different result, write the generated record to a separate file with `--print` and inspect the diff. Preserve the original review record.

The generator uses the [social source profile](../../../integration/local-console/registration/sepolia/social-build.mjs). It independently assembles the funded compiler input from that source set, the extracted text validator and the two funded contracts. Compare with the [rehearsal compiler](../../../integration/local-console/registration/lifecycle/compile.mjs) and [pre-existing output pins](../funded-build.json). A second build by the same operator still needs independent review.

## Inspect the proposed bindings

| Order | Contract | Constructor inputs, in order | Encoded bytes | Runtime immutables |
| --- | --- | --- | ---: | --- |
| 1 | TestCaw | None | 0 | None |
| 2 | CawUsernameRegistration | TestCaw address | 32 | paymentToken |
| 3 | FundedNames | CawUsernameRegistration address | 32 | registry, token |
| 4 | FundedWallet | 1,952-byte ML-DSA-65 public key, fresh nonzero bytes32 domain, FundedNames address | 2,080 | ledger, registry, CAW, keyHash, deploymentDomain |

Each wallet instance needs a distinct reviewed binding. The ledger and wallet must refer back to the same registry and test token. The wallet's keyHash is Keccak-256 of the raw public key. No private key belongs in any review file.

- The two lockfile paths are relative to `integration/local-console`. Each source hash covers the exact UTF-8 text given to solc after profile edits. Each profile input hash covers compact `JSON.stringify` of the entire Solidity standard JSON input in original key order.
- ABI hashes cover compact `JSON.stringify` of the ABI array. Creation hashes cover raw compiler bytes before constructor arguments. Runtime template hashes cover the zero-filled compiler output. Immutable ranges are zero-based byte offsets with lengths in bytes. The compiler's syntax tree identifies the declaring contract and variable at each range.
- A null value means no public evidence has been supplied. Before approval, bind the actual constructor bytes, public addresses, dependencies and immutable values to the reviewed plan. After any separately authorized pilot, verify the signed creation transactions, receipts and actual deployed code against a trusted checkpoint. The [deployment observer](../observer/deployment.mjs) checks the bindings against operator-supplied anchors. Independent finality, execution replay and public acceptance remain separate requirements.
