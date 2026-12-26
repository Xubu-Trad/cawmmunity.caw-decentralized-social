# Same post, another carrier, same gas payer

A post can be delivered even when the first service stays silent. A second service can also return the expected transaction identifier without delivering anything. What can a holder know at each point? This is a local exercise with the published Issue 6 wallet inputs. It has no public sending mode.

[What the holder sees](pipe-review.mjs) · [Fourteen allowed review pairs](wallet-pipes.json) · [Node receiver](wallet-pipe.mjs) · [Go receiver and Geth exercise](wallet_pipe_test.go) · [Separate EELS check](pipe_check.py) · [Tests](pipe-review.test.mjs)

If the wallet changed its policy while the response was missing, [check permission separately from what already settled](POLICY-WINDOW.md).

## Inspect the costs without any archive

From this directory, with Node 24, try the following.

~~~bash
node --test pipe-review.test.mjs
node pipe-review.mjs
node pipe-review.mjs - 22
node pipe-review.mjs - 23
node handoff-view.mjs wallet/22 > first.html
node handoff-view.mjs wallet/23 > second.html
~~~

Open the two local pages offline. The [earlier screen](HANDOFF.md) separates pre-response review from possible outcomes. The new reader takes the same exact pre-response review through four failure cases in both orders. It records an interrupted status check, reopens its record, checks the unchanged review with the other service and keeps the outcome **unknown** until the held evidence is examined.

For every case, `recordedReview` names the transaction, trial chain and contract, payer and maximum native cost, original owner period and counter, post text, single-post scope, committed pool, exclusive deadline, pre-state, charge, recipients and residual. `chargesAndEffects` shows the local result including the network cost on reverts, all three accounts and their resulting counters. Wei and trial token atoms are different units. Five thousand trial CAW means 5,000 × 10¹⁸ atoms. Do not sum alternative outcomes.

| Test | 22 | 23 |
| --- | ---: | ---: |
| Same post and call bytes | Yes | Yes |
| Gas | 171,504 | 57,943 |
| Native wei | 181,003,382,232,768 | 60,755,800,520,724 |
| CAW debit | 5,000 | 0 |
| Local result | Settled | Reverted |

The attempt numbers identify **different** envelopes. A carrier cannot substitute 23 for 22 even though the text and call bytes match. At 22 the address that controls name 1 also holds name 2. The 5,000 CAW debit and the credit to name 2 yield a net change of −3,333.333333333333333334 trial CAW for that address. At 20, those names have different holders. The address controlling name 1 loses the full 5,000. The separate network payer spends wei in both cases. Inspect `byAddress` to see both units. The grouping is by address at the time of the action and cannot establish who controls multiple addresses. The charge, recipients, residual and deadline follow this test program. No community decision about these rules follows.

## What the additional process test does

1. Pin the [previous two-engine comparison](WALLET-DELIVERY.md) and compare each expected review with the small fixed list. Start from the original Issue 6 transaction history. Neither transport can choose an archive, change a recipient, supply a new payer or generate a signature.
2. Keep a private file containing the reviewed attempt. Try each carrier first. The four controlled conditions are refusal, silence without forwarding, a hash without forwarding, and a forwarded copy whose reply was lost. The delivery channel is separate from the reply.
3. Start the other implementation in a fresh process with the original bytes, one second before expiry. A test deliberately forces both successful and failed cases. Indeterminate delivery or changed authority never grants permission to retry. Both implementations must refuse a different transaction and the exact deadline.
4. Examine arrival only inside the local executor. If the first copy arrived, it executes first in this chosen order. The other 84 cases use the later clock. Geth applies the delivered bytes to a copy of the original pre-state and tests an identical additional arrival against the consumed native nonce. Only 28 of the 112 cases actually expect two forwarded copies. EELS replays each existing packet at four times from its separate local state, then checks every ordered result independently of the carrier report.
5. Changing **who pays** is a separate action. The [race comparison](ROUTES.md) shows why a second payer can spend gas on another receipt even for the same post.

## Full local reproduction

Follow [the original setup](README.md) to obtain the exact Issue 6 public test zip. Use a clean environment, Go 1.27.5 with cached modules, Node 24, Linux user/network namespaces and the existing [pinned EELS setup](DIVERSITY.md). Do not use any wallet, keys, network endpoint or real account. Never extract or execute the archive. Set WALLET to its absolute path. Start in the repository root.

~~~bash
set -euo pipefail
umask 077
cd release/sepolia/replay/geth
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
export CAW_PIPE_WALLET="${WALLET:?absolute path of the original Issue 6 archive}"
p=../submission
src=("$p"/{packet,prague,compare,wallet,routes,outage,opening,responses}.go)
tests=("$p"/{wallet_observe,wallet_delivery,wallet_pipe}_test.go)
d=$(mktemp -d)
unshare -rn -- go vet -mod=readonly "${src[@]}" "${tests[@]}"
unshare -rn -- go test -count=1 -mod=readonly -timeout=15m -v \
  -run '^TestArchivedWalletPipes$' "${src[@]}" "${tests[@]}" > "$d/report"
cd "$p"
unshare -rn node pipe-review.mjs "$d/report"
unshare -rn -- "$CAW_EELS_PYTHON" -I -B -c 'import runpy,sys
sys.path[:0]=[sys.argv[1],sys.argv[2]]
sys.argv=sys.argv[3:]
runpy.run_path(sys.argv[0],run_name="__main__")' "$CAW_EELS_SOURCE/src" "$PWD" pipe_check.py "$WALLET" "$d/report"
~~~

A skip, timeout, missing Go reader, absent report or disagreement is incomplete. A copied JSON row cannot prove execution. Include version, source, wallets tested, failed route, first difference and checks skipped. Do not attach packet contents, personal information or private logs.

## 26 December status

Three JavaScript test groups ran under an in-memory byte and assertion adapter. They exercised review selection, changed packets, expiry, lost responses, exact local effects and rejection of disputed results. The four pinned files describe four ordinary account attempts, one contract attempt and nine delegated attempts. Reading them under both service orders and all four failure labels gives 48 settled and 64 reverted cases across 112 combinations. **These are 14 existing attempts viewed eight ways.** Sixteen forced readings cover a stale action counter or ownership period. In a user flow they would require a fresh review. The reader rejects an expired service request even though it can still explain an earlier inclusion.

On 26 December the [native process rerun](INTERRUPTION.md) passed both service orders with all 112 rows matched against Geth and EELS. The new interruption exercise added a further 168 local comparisons. The 42/43 historical comparison and [unresolved 36,800 versus 46,000 gas observation](METERING.md) remain. A user also needs the current wallet policy and gas payer state independently checked. No wallet product, independent relay, live submission, receipt finality, spending permission or public release is established.
