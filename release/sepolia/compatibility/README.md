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

## What fits when only the larger resource total is known?

[ahdmesh's review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/87#issuecomment-7776858899) gives two synthetic distributions at the scalar observation from 12,342,843. The [reproduction](capacity.json) compares the four proposed amounts separately and together against each historical header. It reserves all proposed amounts together before any refund. For a transaction limit L, the test reserves min(L, 16,777,216) in execution and L in state. The four-way total is a conservative envelope across four separate operations.

The observed block usage U is the larger cumulative resource amount. Under those assumptions, both totals are at most U and at least one equals U. The split (U,U) leaves the least space for both. Since execution reserves at most as much as state, a plan that could fit any split has room under (U,0). This gives three outcomes.

* `ALL_SPLITS` means both reservations fit even when both totals equal U.
* `DEPENDS_ON_SPLIT` requires additional resource evidence. The wallet's 33,704,000 limit at 12,342,843 is the example. Leaving 25,185,260 in execution and all 200,000,000 in state works. Exchanging those amounts fails.
* `NO_SPLIT` means the complete up-front reservation cannot fit any distribution. Actual sequential execution could free unused capacity.

At 12,342,872 the four limits together have 676,948 units of conservative arithmetic margin. No comparison identifies either historical resource split, predicts execution, reserves a place or proves inclusion. Use the locked offline replay environment from above with the module dependencies already present.

~~~sh
p=release/sepolia/compatibility
out=$(mktemp -d)
node --test "$p/capacity.test.mjs"
node "$p/capacity.mjs" > "$out/pools.json"
cmp "$p/capacity.json" "$out/pools.json"
(cd release/sepolia/replay/geth && GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0 go run -mod=readonly ../../compatibility/pools.go) < "$out/pools.json"
~~~

[The Geth comparison](pools.go) checks the same 30 synthetic reservations. SHA-256 of `capacity.json` (the input file to the comparison) is `bda0c8fa2486658095d9c7c34ef6e6e68edf8bc2f82d848ffdcbe5cd5a5250a2`.

## Fresh reads of the historical state

The optional [read-only check](recheck.mjs) starts with the header hash from the earlier study. It asks for the four accounts with a canonical block hash and checks each proof with both readers. Providers are fixed public endpoints. Use a fresh filename for each attempt. No signing, account access or deployment is required.

~~~sh
node "$p/recheck.mjs" --online "$out/one.json" panda
node "$p/recheck.mjs" verify "$out/one.json"
node "$p/proof-cases.mjs" "$out/one.json"
~~~

On 16 December ethPandaOps returned the four proofs twice. Both complete packets had SHA-256 `fb2721e9fab4c980f3dad55125633911ba4eae8bdd76932c7c5ce64f7a6370e2`. The ten deliberately altered inputs failed. A reader with different JSON field order can produce a different file digest even when the proofs verify. [Provider results](read-results.jsonl) retain the two unsuccessful paths. Tenderly and PublicNode both returned the matching header and failed on the first historical proof. Try `tenderly` and `publicnode` separately to see whether availability changes.

A single responding source is useful for reproducing account data. It cannot establish independent custody. The comparison concerns historical state under the previously selected hash. Current balances, public inclusion, independent initial trust and all public acceptance checks remain open.

## When can a different order fit?

[ahdmesh’s sequential observation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/87#issuecomment-7790616213) gives a counterexample to treating `NO_SPLIT` as a veto on every ordering. For each resource separately, take the largest sum of previous charges plus the current reservation. The two maxima can occur at different steps. The charges below are hypothetical.

| Proposal | Execution charged | State charged |
| --- | ---: | ---: |
| TestCaw | 1,000,000 | 400,000 |
| CawUsernameRegistration | 1,000,000 | 600,000 |
| FundedNames | 4,000,000 | 2,000,000 |
| FundedWallet | 12,000,000 | 5,000,000 |

Of the 24 abstract orders at the 12,342,843 observation, eight fit with only execution at the measured scalar, zero with only state there and zero with both there. In table order, execution needs 22,777,216. Moving the last item to the front raises it to 30,777,216. Available execution room in that example is 25,185,260. At the later observation all 24 fit even with both resources at the measured scalar.

The [reader](sequential.mjs) and [Geth gas pool](sequential/check.go) agree in 192 comparisons. These include the reviewer’s 120, plus 24 at the state peak, 24 one unit below it and 24 at the second observation. An exhaustive two-item test also compares 41,209 small inputs with direct subtraction. The Go harness uses the same Geth dependency as the previous comparison. The study does not model creation dependencies, actual historical charges, usable deployment order, fees or inclusion.

~~~sh
p=release/sepolia/compatibility
out=$(mktemp -d)
node --test "$p/capacity.test.mjs" "$p/sequential.test.mjs"
node "$p/sequential.mjs" > "$out/sequential.json"
cmp "$p/sequential.json" "$out/sequential.json"
(cd release/sepolia/replay/geth && GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0 go run -mod=readonly ../../compatibility/sequential/check.go) < "$out/sequential.json"
~~~

The [sequential JSON](sequential.json) has SHA-256 `28a89798c0c45dae8d46c01daa075201da2a4c5ea86e47b851a5ad1689aabddf`. On 17 December UTC the local ethPandaOps read matched the earlier four-proof packet file digest and all ten altered inputs failed. Tenderly and PublicNode still stopped at the first proof here. The reviewer independently verified recorded proofs and reported no fresh set from their environment. Both observations stand. This does not change the release decision.

## Two limits have to fit the same order

[ahdmesh’s third review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/87#issuecomment-7792526490) showed why using the two smallest numbers from different orders gives the wrong answer. For these four hypothetical charges, no order fits 21,966,000 units of execution room and 33,704,000 units of state room together. The table keeps the orders that actually achieve each trade-off. Item numbers are zero based in the order of the original four proposals.

| Execution room | State room | Orders |
| ---: | ---: | --- |
| 21,966,000 | 36,304,000 | 1230, 2130 |
| 27,882,000 | 35,704,000 | 2310 |
| 28,777,216 | 33,704,000 | 3210 |

If only 0123 is allowed, the minimum pair becomes 22,777,216 and 36,704,000. In a smaller example two items each reserve eight on each dimension. They charge (0,5) and (5,0). Either (8,13) or (13,8) works, but (8,8) fails in both orders.

[The reader](frontier.mjs) accepts up to eight proposals and optional precedence edges, keeps tied orders and rejects cyclic prerequisites. The [results](frontier.json) cover all 24 orders at the 36 intersections formed by the three execution thresholds, three state thresholds and one unit below each. [Geth](sequential/frontier_test.go) matched all 864 choices, including cases with no feasible order, then checked 0123 separately and the two-item example. The JavaScript tests also compare direct enumeration under all 64 subsets of forward edges.

We checked the review ZIP (SHA-256 `01f122121d2df45347cb53a78dd831d53f9ab52334ca1f95138d482c5b0eab26`) and all 15 listed files. The reviewer’s 192 outcomes and peaks, and all 36 sets of admitted orders, match this calculation. The reviewer reports HTTP 403 on ethPandaOps and unavailable historical proofs from the two other providers. A retained proof that verifies in both places still leaves fresh acquisition unresolved.

~~~sh
p=release/sepolia/compatibility
out=$(mktemp -d)
node --test "$p/capacity.test.mjs" "$p/sequential.test.mjs" "$p/frontier.test.mjs"
node "$p/frontier.mjs" > "$out/frontier.json"
cmp "$p/frontier.json" "$out/frontier.json"
(cd release/sepolia/replay/geth && GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0 go test -count=1 -v -mod=readonly ../../compatibility/sequential/check.go ../../compatibility/sequential/frontier_test.go)
~~~

The charges and the prerequisite examples are synthetic. Actual constructor dependencies, nonces, measured resource use and public inclusion are still open. The release decision and zero spending allowance are unchanged.
