# Who can still withdraw after the final test grant?

**PASS_WITHIN_SCOPE** · [Recorded balances](grants.json) · [Local calls](grants.go) · [Separate calculation](compare.mjs)

A person who missed the last grant could still receive a username, unstake and withdraw **40,000 tCAW**. The former owner could no longer control that name. The opening grant balance, the stake and earned rewards belong to different steps of this example. A transfer does not hand over the other contents of a personal wallet.

## Reproduce offline

Use a checkout containing these files, Go 1.27.5 with the pinned [Geth module](../../replay/geth/go.mod) available locally, and Node 24.20.0. Reproduce `four.json` from the [original build](../../pilot/RUN.md). Verify that its SHA-256 is `7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7`. The executable reads only that fixed compiler output. Do not supply an account file. Use absolute paths for `four` and `out`.

~~~sh
set -eu
out=$(mktemp -d)
l="$PWD/release/sepolia/pilot-review/limits"
(
  cd release/sepolia/replay/geth
  export GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
  go run -mod=readonly "$l/grants.go" "$four" > "$out/grants.json"
)
cmp "$l/grants.json" "$out/grants.json"
node "$l/compare.mjs" "$out/grants.json"
node --test "$l/limits.test.mjs"
~~~

Expected SHA-256 of the recording is `3a7228bef1d00e2d99eba45ec33843223597daef568e9abe8ec3a93060748b1f`. Keep other results. A successful byte comparison is a reproducibility check only.

## Accounting

Start with the fixed test token, registration contract and funded ledger in an empty in-memory Geth state. Verify each grant event, the new caller balance and its claim flag. Copy the same 9,999-grant state twice. In each branch a different caller arrives first. The two distinct closing roots are recorded.

| Point | Observed effect |
| --- | --- |
| Last grant | The first new address receives 2,000,000,000,000 tCAW. The second gets `ClaimsExhausted` and its claim flag stays false. |
| Return | A third holder returns a whole grant to the token address. Inventory is positive. No new claim slot opens. An earlier claimant still gets `AlreadyClaimed`. |
| Registration | Two names of at least eight characters each cost 1,000,000 tCAW. Each allowance is consumed. The fixed trial sink receives 2,000,000 in total. Supply is unchanged. |
| Credit and stake | The last claimant deposits 35,000 and stakes 10,000. A different holder pays 5,000 to publish. The only eligible stake earns 5,000. Available credit becomes 30,000. |
| Control | An ordinary transfer gives the unsuccessful claimant control of the 30,000 credit and the 10,000 stake. Both tested former-owner calls and the new owner’s call with the old epoch revert without a storage or event change. |
| Exit | The new owner unstakes 10,000 and withdraws 40,000. The name retains the 5,000 lifetime receipt. Remaining stake and available credit are zero. Counting the receipt as spendable a second time fails reconciliation. |

The comparison reads every participating address and checks the final supply, including returned stock and the sink. The 9 refusals reported per branch include one shared early duplicate. Each failure check compares the revert reason, empty event list and state roots at the call boundary. In an actual signed transaction a revert can still consume gas and the submitter’s nonce.

## Boundaries

These are synthetic call frames with the Sepolia chain ID, Geth’s rules at height 12,342,872 and timestamp 1,797,338,580. The computed roots describe two isolated test states. No public state or live contract is involved. There is no signed envelope, receipt inclusion, real sponsor, pool fairness guarantee, wallet authorization test, transaction fee measurement or independent operator. One grant per address does not establish one grant per human. A depleted pool means a new participant needs an alternative source of test units. Neither a new minting power nor a privileged recovery function was added.

The example retains the existing sink and execution-time gift behavior for comparison. Questions 1 and 10 remain open. The [other recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88) uses another chain and another account. Adding the two withdrawal amounts would be misleading.
