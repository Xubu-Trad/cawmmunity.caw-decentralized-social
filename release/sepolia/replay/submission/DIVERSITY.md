# What happens if both relays deliver?

Two independently implemented execution engines applied the existing signed synthetic transactions. Neither requested a key or a new signature. One operator ran both engines. [ahdmesh independently reconciled 116 fields](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/7#issuecomment-7902100814) **using observed gas**, before this second gas calculation. His result covers the arithmetic and native payer disclosure on the original E-01 exercise.

## Result on 21 December 2026 UTC

[The comparison](prague-summary.json) includes the hashes of both Geth files and the full Python result. The [new reader](prague_read.py) never opens a Geth result. It derives execution from the two fixed public packages, including the two possible orderings of the original competing envelopes. It checks 2,736 application calls (including the exact bytes of 15 reverts), 87 code reads, 95 nonce reads and 82 native balance observations. Calls run without committing their state changes. Both attempts in a shared block are executed before block-end queries.

| Input | Executed | Captured receipt fields matched | Posted / reverted | Additional check |
| --- | ---: | ---: | ---: | --- |
| Wallet #6 | 43 | 42 | 6 / 8 | All 10 delegations had the expected authority, target code and nonce change |
| Relay #7 | 38 | 38 | 14 / 9 | Three additional attempts have no mined receipts and are excluded from execution counts |

[The separate comparison](prague_test.py) checks the fee payer, transaction hash, calldata, review terms, time, body, recipients and every disclosed account field before and after all 37 posts. It also checks four per-transaction results and two fresh quotes across **both** delivery orders. It refuses 418 altered results. Run it on outputs of fresh executions. An altered summary or a matching file alone cannot establish that an engine actually ran.

| Order | Native nonces in relay / alternate order | Application nonce | Gas | Simulated wei |
| --- | --- | --- | --- | --- |
| Relay then alternate | 4,0 → 5,0 → 5,1 | 0 → 1 → 1 | 166,077 then 57,979 | 189,276,748,689,825 then 66,078,244,502,775 |
| Alternate then relay | 4,0 → 4,1 → 5,1 | 0 → 1 → 1 | 166,077 then 57,979 | 189,276,748,689,825 then 66,078,244,502,775 |

Only the first post takes 5,000 simulated CAW. ID 2 receives 1,666,666,666,666,666,666,666 base units, ID 3 receives 3,333,333,333,333,333,333,333 and 1 stays in the pool. ID 2 shares an owner with the payer here. That choice conflicts with the funded experiment's owner-group exclusion. [The allocation question is open](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/104). The duplicate leaves every observed application field unchanged. Its native cost is real within this simulation. Loss of a relay response cannot safely trigger an automatic resubmission.

**Strict historical match remains incomplete.** The [first wallet authorization](METERING.md) cost 46,000 gas in both empty-state replays. The capture recorded 36,800. Giving the authority either one or two synthetic wei reproduced 36,800 in each engine. [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702#behavior) changes the refund for a nonempty account. The original balance is unknown. A different nonzero control is insufficient to identify the original state. Neither engine can fill that gap.

## Run on a clean offline Linux host

Use the [two original public zip files and Go environment](README.md#reproduce-in-a-clean-checkout) and [pinned Python environment](../diverse/eels/README.md). The Python engine here is Prague from execution-specs `4721bbed3f58027479ff930ba09e8c2ef7fd669e`. Tested with CPython 3.12.16, Go 1.27.5 and Geth 1.17.11. Set `CAW_EELS_SOURCE` to the trusted directory **containing** `src/ethereum`, `CAW_EELS_PYTHON` to the locked virtual environment's executable, and `WALLET` and `RELAY` to the absolute paths of the original archives. Do not execute anything from an evidence zip. From the repository root run the following.

~~~bash
set -euo pipefail
umask 077
cd release/sepolia/replay/geth
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
export CAW_E01_FILE="$WALLET"
p=../submission
src=("$p"/{packet,prague,compare,wallet,routes,outage,opening,responses}.go)
tmp=$(mktemp -d)
unshare -rn -- go test -mod=readonly -count=1 -v "${src[@]}" "$p"/{compare,opening}_test.go
unshare -rn -- go vet -mod=readonly "${src[@]}" "$p"/{compare,opening}_test.go
unshare -rn -- go build -mod=readonly -o "$tmp/check" "${src[@]}"
unshare -rn -- "$tmp/check" "$WALLET" "$RELAY" > "$tmp/geth.json"
unshare -rn -- "$tmp/check" --outage "$RELAY" > "$tmp/paths.json"
eels(){
  unshare -rn -- "$CAW_EELS_PYTHON" -I -B -c 'import runpy,sys
src=sys.argv.pop(1)
sys.path.insert(0,src)
sys.argv=sys.argv[1:]
runpy.run_path(sys.argv[0],run_name="__main__")' "$CAW_EELS_SOURCE/src" "$@"
}
eels "$p/prague_read.py" "$WALLET" "$RELAY" > "$tmp/eels.json"
unshare -rn -- python3 -I -B "$p/prague_test.py" "$tmp/eels.json" \
  "$tmp/geth.json" "$tmp/paths.json" > "$tmp/comparison.json"
cmp "$p/prague-summary.json" "$tmp/comparison.json"
rc=0
eels "$p/prague_read.py" "$WALLET" "$RELAY" --require-exact > "$tmp/strict.json" || rc=$?
test "$rc" = 2 && test ! -s "$tmp/strict.json"
~~~

A normal run preserves the discrepancy. Strict mode refuses it and writes no Python report. The comparison checks published fields against the two pinned Geth files. It excludes human-readable case labels. The original data supplies the local clock, order, base-fee context inferred from the uncapped effective price, token override, snapshot controls and synthetic opening funds. Neither reader proves a canonical public block or historical fee market. No actual public mempool, live sponsor, independently operated relay, consumer wallet compatibility or initial chain trust follows. Do not promote a community arithmetic check into acceptance of these rules.
