# Would the trial fit the observed Sepolia rules?

**PASS_WITHIN_SCOPE for a historical rule and cost check. Public inclusion, initial trust and independent operation remain INCOMPLETE. No public transactions. Zero wei approved.**

This adds an offline comparison alongside [#82](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82) at `33f64c8aff428106cf64d8d8c50bf042dec5d27e`. All contract, wallet, review and relay bytes are unchanged. See [the stable comparisons and payer budgets](expected.json) and [the historical proof result](history.json).

## Two separate tests

1. The [existing review format](../pilot/plan.mjs) generated four **disposable chain 31337** returns in memory. No owner input, keystore, public-chain signature, publishable transaction, transport or broadcast is involved. Ethers and Geth independently decoded the type, chain, sender, nonce, empty destination, value, empty access list, fee caps, gas, signing digest and CREATE address. The second reader independently checked the creation hashes and lengths, decoded and re-encoded the constructor arguments, and checked the expected immutable bindings through the installed code hash. The synthetic review window includes its last second. One second later, the original comparator refuses it. A review expiry is never a transaction revocation.
2. Executing that first envelope on 31337 **must revert** with `TEST_CHAIN_ONLY`. The original token restricts the network. The ledger also has a chain restriction. The first integrated attempt hit this expected boundary. The corrected test preserves it. Geth rejects all four 31337 senders when evaluated with the Sepolia signer. The second test uses simulation messages only under the pinned Sepolia schedule, an isolated empty world with disposable balances, and the actual historic header's time, gas limit and base fee. No live state is changed or replaced. Signature recovery and hypothetical cost are separate findings.

## Header and size checks

The [Sepolia announcement](https://blog.ethereum.org/2026/09/17/glamsterdam-testnet-announcement) gives activation slot 11,296,768. Geth 1.17.11 selected Amsterdam for the checked header, with switch time 1791294816. The code checks both sides of that fork against the pinned client. See [EIP-8037](https://eips.ethereum.org/EIPS/eip-8037) for the two gas dimensions and [EIP-7954](https://eips.ethereum.org/EIPS/eip-7954) for code size.

| Role | Complete init bytes | Runtime bytes | Proposed limit | Prior Osaka gas cap | Amsterdam gas check |
| --- | ---: | ---: | ---: | --- | --- |
| TestCaw | 3,074 | 2,076 | 4,966,000 | Fits | Fits |
| Registry | 6,619 | 5,608 | 11,882,000 | Fits | Fits |
| Funded ledger | 10,064 | 9,475 | 19,308,000 | Exceeds | Fits |
| Participant wallet | 19,627 | 16,666 | 33,704,000 | Exceeds | Fits |

The reader checks gas and code exactly at each limit and one over. The regular gas cap is 16,777,216. Amsterdam also has a total cap of 4,294,967,295. The block pool reserves the regular and state quantities separately. A full total allowance alone cannot establish either admission or successful execution. The checks exercise actual metering, runtime hashes and fees, a local pool profile and separate insufficient-state and insufficient-execution controls. The init and runtime ceilings tested are 131,072 and 65,536 bytes.

At signed descendant 12,342,872 the header recorded 199,999,428 gas limit and 129,462,480 used. Their difference, 70,536,948, exceeds all four proposed limits together by only 676,948. An earlier advisory observation at 12,342,843 gave a conservative remainder of 25,185,260, below the proposed 36,156,000 core sum. These are historical comparisons. Do not infer a reserved slot, available block order, mempool acceptance, future inclusion or ability to add to an already mined block.

## Reproduce offline

Use Node 24.20.0, Go 1.27.5, [the locked compiler, four.json and historical inputs](../pilot/RUN.md) with LF files and the offline Go module cache. The site, deployed services and participant accounts are unnecessary. Keep `CAW_ONBOARD_INPUTS` outside this checkout.

~~~sh
p=release/sepolia/compatibility
node --test "$p/checks.test.mjs"
node "$p/historical.mjs" "$CAW_ONBOARD_INPUTS" > "$work/history.json"
cmp "$work/history.json" "$p/history.json"
node "$p/rehearse.mjs" "$work/four.json" "$CAW_ONBOARD_INPUTS" > "$work/run.json"
~~~

The last command reruns the signed history. Omitting the final directory repeats only the local comparison against previously recorded public bytes. `recheckedHistory` distinguishes these modes. No raw signatures are logged. The historical result SHA-256 is `eafa2dec4842ed76f36e36a705338132071f80f2cd75813a0a7c0913208694f9` and the stable fixture digest is `297e8311f5a2f053f697e82050bcb42523e0fac250f15556c66f83455399f93f`.

Three disposable runs on 15 December produced 54,103,835, 54,103,847 and 54,103,823 receipt gas across four creations. Each had a distinct pair of accounts. Gas can vary with calldata. Each passed 20 refusal checks plus four deadline and four revision checks. The six test groups include provider loss, stale or substituted inputs, a missing proof and a perturbed role budget. During development a budget comparison missed the CLI's three raw-run hashes and a control expected the wrong rejection label. Both were corrected and rerun.

## Checkpoint path

The initial observation at slot 11,800,320 failed the adjacent-slot check. The preceding execution header was at slot 11,800,318, a 24-second interval. A later attempt showed that the base history stopped one update short. We kept both failures and did not relax either requirement. The existing `pilot/history.mjs` extended a separate copy with update 1439. The RPC header sample is advisory only. Three URLs returned the same header. That is not authentication of consensus or operators.

The unchanged verifier then completed from checkpoint 11,800,352 to signed descendant 11,800,416. The historical consistency walk covers 338 rotations. Two independently fetched public proof responses from ethPandaOps and Tenderly matched after decoding. Both are included in `observation.b64` with the ten public checkpoint records. The offline reader checks compressed and source hashes, enumerates allowed files and uses the unchanged consensus and account verifiers. Recovery uses the exact previously pinned period supplement. It reads no user data. Root selection remains a builder observation under the existing assumptions. No independent trust or custody is implied.

The payer at this block had 2.5 Sepolia ETH, nonce zero and empty code. The three **conditional** core addresses were absent. This test does not verify the current pending nonce, a new deposit, a public CAW account or ownership of a wallet. No address is reserved. Do not send anything to a projection.

## Role budget

At a hypothetical 50 gwei ceiling, core creation reserves 1.8078 test ETH and leaves 0.6922 at the observation. At 100 gwei it exceeds the balance by 1.1156. Independently provisioned roles must cover the participant wallet (1.6852 at 50 gwei), seller (0.19), peer (0.23825), fault controls (0.05) and the selected sponsor (1.8049). The second sponsor must independently be capable of a round. Never bill both for one accepted operation. Sponsor capacity is a model, not a grant. The full 29 operations reserve 5.77615 test ETH across roles in this model. The observed base-fee scenario adds an illustrative 0.1 gwei tip. No fee estimate is a current quote or a request to fund an account.

Refresh independently chosen checkpoint and archive inputs, payer balances, nonces, bytecode, fork, block capacity and fee policy before any future authorized action. Keep sponsor custody separate. No reviewer, operator or user approval follows from this exercise.
