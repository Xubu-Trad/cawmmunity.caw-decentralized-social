# What changed before the replacement arrived?

[Reopen the cost review after an interruption](INCLUSION.md). A visible post can still have an outstanding gas bill for a second payer.

An address can stay the same while its permissions change. During E01-06a a delegated wallet moved to a second target with the **same runtime code**. The old post still succeeded. A person who reviewed the earlier target would have missed that change if the app checked just the name, the owner and the target code hash.

[Reviewed fields](retry-guard.mjs) · [Geth observations](wallet_observe_test.go) · [Forced delivery](wallet_delivery_test.go) · [Python execution](wallet_observe.py) · [All costs and comparisons](wallet-delivery.local.json)

## Two tests with different meanings

1. Run the original 43 local transactions in two Ethereum implementations. Before each of the last 26, compare the name registry, three accounts, wallet code and delegation target, account nonce, application nonce, ownership period, sending address, payer nonce and payer balance. Compare the exact 14 post effects. The zip supplies the synthetic chain and order. Both readers reproduce 42 of the 43 original receipt comparisons. The [initial authority gas gap](METERING.md) is still open.
2. Each reader copies each of the 14 pre-states four times. It forces the same archived signed post through at its recorded time, a second before its deadline, at the deadline and a second after. A second arrival repeats **the whole transaction**. Geth and EELS must agree on the outcome, complete resulting application ledger, gas charged to that payer and rejection of the duplicate. These are independent reruns of one operator’s data. There is no live network.

| Local clock | Posts settled | Reverted | Extra receipts for byte-identical duplicates |
| --- | ---: | ---: | ---: |
| Recorded | 6 | 8 | 0 |
| Deadline minus one second | 6 | 8 | 0 |
| Deadline | 0 | 14 | 0 |
| Deadline plus one second | 0 | 14 | 0 |

The E-01 program in this archive has an exclusive deadline. Other trials can use a different rule. Every first inclusion cost gas, even the failures. Every revert left the three application accounts unchanged. The 56 identical repeats all stopped at the native nonce check. Reissuing the same action from a different payer can still spend gas. See [the interruption test](CARRIER.md).

Example at index 22, in local units. The three accounts started with a 1 to 2 split across the eligible stake. Name 1 paid 5,000 trial CAW. The same address held name 2. A separate address paid network gas. [Compare the separate effects by address](WALLET-PIPES.md). IDs 2 and 3 gained 1,666,666,666,666,666,666,666 and 3,333,333,333,333,333,333,333 base units. One base unit remained. The transaction used 171,504 gas. The [table](wallet-delivery.local.json) separates this native charge and its cap from the CAW debit and gives the exact payer, before and after credit and the two recipients' amounts. These amounts describe a test fixture. The community has not approved this schedule.

## What a retry can tell the user

Keep a pin of the specific reviewed request and state away from both carriers. Reopen the review, request and current state before comparing. Stop if the native payer, transaction, validity window, content, authority, code, policy target, balances, credits, stake, distribution or replay counters differ. When nothing visible differs, **simulate again**. A contract wallet can change its permission rules in storage without changing its address or code. A failed call can still cost gas. A hash alone leaves the result unknown.

The last five rows in the report are explicit comparisons. Hold the request and gas payer fixed and substitute an earlier local view of the wallet and ledger on the same branch. There is no claim that the user actually reviewed those earlier views. The check calls for another review after a contract takes ownership (19 to 20), a post consumes the action nonce (22 to 23), a target with identical code takes over (29 to 30), a different policy takes over (32 to 33) and a name leaves and returns to the same wallet (35 to 37).

The comparison is a local refusal rule. Neither outcome can send, sign or grant permission. The pin binds one review and must be obtained separately. It cannot certify the state, prove broadcast, enforce anything at settlement or decide who controls a wallet. The harness pins the complete two-engine output before interpreting it, including the known test address and chain. The comparison helper takes already decoded data from that trusted harness. It is not an unconstrained wallet decoder. No fallback to a different payer, delegated signing, deployment or real funds.

## Repeat offline

Use the pinned [Geth and EELS environments](DIVERSITY.md) and Node 24. Set `WALLET` to the absolute path of the original [issue 6](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/6) zip. Its SHA-256 is `cca343fbef9277600215f910663b9bf367d5ed47303820a8c7039874187af7b4`. Set the same `CAW_EELS_PYTHON` and `CAW_EELS_SOURCE` variables as in that guide. Never execute programs from a submitted zip. With the dependencies cached, start at the repo root in Bash.

```bash
set -euo pipefail
umask 077
export GOTOOLCHAIN=local GOWORK=off GOPROXY=off CGO_ENABLED=0
export WALLET="${WALLET:?absolute archive path required}"
cd release/sepolia/replay/geth
tmp=$(mktemp -d)
p=../submission
src=("$p"/{packet,prague,compare,wallet,routes,outage,opening,responses}.go)
export OBSERVATIONS="$tmp/geth.json"
unshare -rn go test -mod=readonly -count=1 "${src[@]}" \
  "$p"/wallet_{observe,delivery}_test.go -run '^TestRetryRead$' -v
test -s "$OBSERVATIONS"
cd "$p"
unshare -rn "$CAW_EELS_PYTHON" -I -B -c 'import runpy,sys
sys.path[:0]=[sys.argv[1],sys.argv[2]]
sys.argv=sys.argv[3:]
runpy.run_path(sys.argv[0],run_name="__main__")' \
  "$CAW_EELS_SOURCE/src" "$PWD" wallet_observe.py "$WALLET" "$OBSERVATIONS" > "$tmp/paired.json"
unshare -rn node --test retry-guard.test.mjs
unshare -rn node wallet-delivery.mjs "$tmp/paired.json" > "$tmp/retry.json"
cmp "$tmp/retry.json" wallet-delivery.local.json
```

A missing archive, skipped Go test, changed initial state or comparison difference cannot produce a fresh passing report. Use a new empty working directory for every run. Retain failed outputs separately and report the revision, platforms and first disagreement. Do not post account records or keys.
