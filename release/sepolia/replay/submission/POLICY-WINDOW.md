# What if the wallet changes its mind after a timeout?

[Compare two partial receipt records](PAIRED.md) · [Offline reader](paired-reviews.mjs) · [Interruption controls](paired-reviews.test.mjs)

The first carrier goes quiet. The second returns an identifier. The user still needs two answers.

* **What did the earlier post cost?** Inspect the saved receipt independently of the wallet's answer today. A timeout leaves both the post and the bill unknown. A later revocation cannot undo a receipt.
* **Would the same review still apply?** Recheck the caller, validity window, wallet policy and delegation. Even an unchanged answer requires a fresh execution check. There is no retry button here.

[Decision code](resume-policy.mjs) · [Offline example](policy-rehearsal.mjs) · [Checks](resume-policy.test.mjs) · [Geth fixture](policy_window_test.go) · [Envelope delivery](WALLET-PIPES.md)

## Read three cases without a wallet or a client installation

Use Node 24 in this directory. The local data files are pinned. There is no HTTP client, key prompt, arbitrary transaction input or public broadcast path.

~~~bash
node --test resume-policy.test.mjs
node policy-rehearsal.mjs
~~~

Look at the entries marked `return`. At first the wallet would accept the dummy query, then refuses it, then would accept it again. Its address, final code and final response look unchanged. The middle reading still requires a new review. A gap, a new caller, a new delegate with the same code, an altered review or a shorter policy window each stop reuse too. No input can turn on sending.

Each entry includes the text, chain-specific review, ownership period, action counter, time window, sender, gas ceiling, recipient name IDs and holders, credited amounts and remaining trial accounts. For exact scope, target and application state inspect `q` in the [reader](resume-policy.mjs). The gas payer is the same in all three examples. Their ceiling was 120,000,000,000,000,000 wei per transaction. One test CAW is 10¹⁸ atoms here.

| Saved Issue 6 attempt | Earlier observation | Trial CAW charged | Gas paid in local wei |
| --- | --- | ---: | ---: |
| 20, contract | Posted | 5,000 | 183,119,171,472,076 |
| 22, delegated | Posted | 5,000 | 181,003,382,232,768 |
| 33, prior signer after a delegation change | Reverted | 0 | 100,116,904,114,143 |

The two successful rows each credit 1,666,666,666,666,666,666,666 atoms to name 2 and 3,333,333,333,333,333,333,333 to name 3, with one atom left over. These are earlier local measurements. No new payment or decision about rounding follows.

## Exercise stateful wallet replies

[ERC-1271](https://eips.ethereum.org/EIPS/eip-1271) permits policy to depend on state or time. [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702) lets a wallet obtain code from a different address. Our inert test double checks an expiry, caller and test review in the wallet's own storage. For the delegated case the code address stores the **opposite** answer. Calling that address directly would give the wrong feedback. Two different code locations have identical code.

The review ID is a synthetic challenge. The ABI byte string is empty. No signature is created or checked. This exercises the read context only. Requiring an exact 32-byte response and limiting gas to 100,000 are local controls. A wallet that needs more gas needs independent review. Read failures cannot establish revocation.

Run the following from the repository root using the [existing Go environment](DIVERSITY.md), Node 24 and Linux namespaces. This test needs neither the original ZIP nor a network service. Its only executable input is the local reviewed source. No external bytecode is accepted.

~~~bash
set -euo pipefail
cd release/sepolia/replay/geth
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
p=../submission
src=("$p"/{packet,prague,compare,wallet,routes,outage,opening,responses}.go)
checks=("$p"/{wallet_observe,wallet_delivery,wallet_pipe,policy_window}_test.go)
unshare -rn go vet -mod=readonly "${src[@]}" "${checks[@]}"
unshare -rn go test -mod=readonly -count=1 -timeout=3m -v \
  -run '^TestLocalPolicyWindow$' "${src[@]}" "${checks[@]}"
~~~

Require a named pass for `TestLocalPolicyWindow`. Any skipped or missing dependency is incomplete. The Go test reads the Node controls, installs only its own fixed test program and checks 75 read contexts. It also checks all 52 opposite answers on the code addresses and 225 changed ABI inputs.

## Scope on 26 December

Four JavaScript groups, including 43 refusals, passed with an in-memory test adapter. There were 26 variations of **three** earlier posts. Of the variations, 23 asked for a new review and three still required fresh execution. The replacements' replies alone left the charges unknown in every case. A separate in-memory arithmetic check of the short program agreed on all 75 results, 52 opposite answers and 225 refusals. On 26 December the [native rerun](INTERRUPTION.md) passed the Node tests and the Geth policy exercise, including the named TestLocalPolicyWindow. These results concern the local policy controls only.

These wallet policies and their sample IDs are invented. They are not authenticated chain blocks or real authorization proofs. The receipt data comes from the [prior local comparison](WALLET-DELIVERY.md), including its unresolved [opening balance](METERING.md). The mock cannot establish policy continuity between observations. Independent transport, wallet product coverage, fresh execution, finality, custody and public use all remain open.
