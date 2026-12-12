# Sepolia Test CAW

**Candidate for local review. Public Sepolia has no attested deployment in this packet.** The addresses and receipts in [registration-local.json](registration-local.json) belong to a terminated local Anvil run. Never send Ethereum CAW or other assets to those addresses.

## Issuance and use

[TestCaw](TestCaw.sol) is a separate ERC-20 test currency with 18 decimals and the symbol `tCAW`. It has no redemption mechanism. Its no-argument constructor requires chain ID 11155111 and issues a fixed supply of 20,000,000,000,000,000 tCAW to the contract itself. The initial deployer receives zero. There is no owner, proxy, further mint, pause, sweep, whitelist or privileged distribution path.

The contract holds 10,000 grants of 2,000,000,000,000 tCAW each. Each caller can use `claim()` once while grants remain. Calling the faucet needs native gas and no token allowance. Check `claimed(account)`, `claims()` and `CLAIM_LIMIT()` before attempting a grant. Any holder can use ordinary ERC-20 transfers to fund a second test account or custody contract. Tokens sent back to the reserve cannot reset the claim count.

The grant covers the most expensive single-character [username tier](../../UsernameTerms.sol) and leaves room for stake and social actions. The grant size, supply and limit are test decisions. They model neither mainnet scarcity nor a fair allocation across people. One person can control many addresses and exhaust the reserve. After exhaustion, testing would depend on existing holders sharing balances or a fresh deployment. No operator can top up the issuance limit.

## Reproduce locally

Use Node 24.20.0, npm and Anvil 1.5.1 on PATH. From the repository root run

~~~sh
npm ci --prefix integration/local-console --ignore-scripts --no-audit --no-fund
npm ci --prefix integration/local-console/registration --ignore-scripts --no-audit --no-fund
node integration/local-console/registration/sepolia/test-registration.mjs
~~~

The [runner](test-registration.mjs) accepts no arguments and starts fresh loopback nodes without injecting code or balances. A creation simulation on chain 1337 must revert with `TEST_CHAIN_ONLY`. A second local node using chain ID 11155111 executes the following sequence.

| Block | Receipt | Expected outcome |
| --- | --- | --- |
| 1 | TestCaw | Full supply credited to the reserve. Deployed bytecode matches the pin. |
| 2 | claim | Tester receives exactly one grant. |
| 3 | repeatClaim | Expected status 0. The grant counter and balances hold, no logs are emitted and the caller pays gas. |
| 4 | secondClaim | The deployer qualifies for the same amount as an ordinary tester. |
| 5 | UsernameRegistration | The generic [registry](../UsernameRegistration.sol) binds the test token and quotes the expected name price. |
| 6 | approve | Tester approves exactly 1,000,000 tCAW. |
| 7 | register | The tester receives the `hunter01` NFT. The sink receives 1,000,000 tCAW and the allowance falls to zero. |

Registration without approval and duplicate registration are rejected in simulation. The test checks two distinct grants and a repeated claim. It does not exhaust the 10,000-grant reserve. New runs generate fresh addresses, block hashes and transaction hashes. Compare token bytecode, receipt statuses, events and amounts. The generic registry runtime includes the local token address, so its hash can change between runs.

The [manifesto](../../../../sources/primary/manifesto-pinned.md) specifies sending the username cost to zero. This fixture exercises the historical sink candidate at `0xdEAD000000000000000042069420694206942069` and verifies unchanged total supply. It demonstrates an exact payment to that address. A literal zero-address burn and the [C-001 decision](../../../../docs/C001_REGISTRATION_DECISION_PACKET.md) remain open.

## Build identity

The [compiler policy and pins](test-token.mjs) use OpenZeppelin Contracts 5.4.0, solc-js 0.8.30+commit.73712a01, Cancun, optimizer enabled with 200 runs, viaIR disabled and metadata bytecode hash set to `none`. Keccak-256 covers decoded bytecode bytes. The source file and the dependency lockfiles are also necessary to reproduce the contract.

| Bytecode | Keccak-256 |
| --- | --- |
| Creation, no arguments | `0x29c8dc67f3d57c6c97060b0552358c460987d4a7fa75ff11f4b98b46ffd4ce4c` |
| Runtime | `0x00509ca7bafaa5dd4b946522dd8c4c6f341eb73306120262525e0c225263c37f` |

Chain ID and matching code alone cannot identify a public deployment. Before adopting a particular instance, independently verify the chain, creation receipt and input, address, runtime, initial allocation and links from the consuming contracts against the reviewed [release plan](../../../../release/sepolia/README.md).
