# Did the post get through?

A reply can disappear before a post does. Even after the deadline, a holder needs evidence of **what happened to the original request**. These tests use fourteen previously published Issue 6 posts in an isolated local executor. They create no signatures or new payments.

[Repeat the run](check-interruptions.sh) · [Outcomes](interruption-results.json) · [View costs](interruption-page.mjs) · [Geth](interruption_test.go) · [EELS](interruption_check.py) · [Reader](interruption.mjs)

## What changed in this trial

The [earlier pipe test](WALLET-PIPES.md) gave priority to an earlier arrival. The new test reopens the retained intent, reverses carrier order, tries the replacement first, forces late execution and considers the case in which neither carrier produces evidence. Both implementations receive a bounded pipe and an immutable review of one specific archived packet. They have no wallet or endpoint. The alternate route is a **direct local execution of the same bytes** after two ineffective services. It demonstrates independence from the two processes on this host. It establishes nothing about a third party's ability to deliver to a public chain.

| Responses or interruption | What reached the local executor | What the holder can report |
| --- | --- | --- |
| Silence then hash | No observed inclusion | Unknown amounts and resulting state |
| Refusal then empty acknowledgement | Directly read reviewed packet, one second before deadline | Only the measured receipt |
| Both replies lost | Replacement first, then the same packet | Duplicate rejected with no second receipt or state change |
| First reply lost, empty replacement | Original at the exclusive deadline | Revert, no CAW change, gas paid |
| Silent then forwarded | Replacement included one second after expiry | Revert, no CAW change, gas paid |
| Refusal then hash, attempted restart at deadline | Restart refused, no observed inclusion | Earlier outcome remains unknown |

A lost reply or hash cannot choose an outcome. The program reopens the prior review and shows **unknown** until the matching local measurement is available. Each row starts from a separate copy of the historical state. The executor also attempts a duplicate after each inclusion. Never add costs across these alternatives.

The display separates name, holder, recipient and gas payer. It includes the action, exact text, chain and program, relevant epoch and nonce, validity interval, exclusive deadline, pool commitment, review and envelope identifiers. The local quote is 5,000 test CAW. Name 2 receives 1,666.666666666666666666 and name 3 receives 3,333.333333333333333333 on a local settlement. One base unit remains. A holder controls two names in this example. Per-name credit and net change by holder are different numbers. The gas payer's cost is measured separately in wei.

These numbers are properties of this historical E-01 exercise only. They decide no fee, rounding or deadline rule for Community.CAW. A test can force execution even where the wallet review would stop. A real application must check permission, current state and terms again before making any spending decision. There is no spending path here.

## Look at the alternatives without an archive

From `release/sepolia/replay/submission` in a trusted checkout, run with Node 24. The dash uses already pinned examples. Use a fresh output folder outside the checkout.

~~~bash
set -euo pipefail
umask 077
folder="$(mktemp -d)"
unshare -rn node --test --test-concurrency=1 *.test.mjs
unshare -rn node interruption.mjs - 22 at-deadline go
unshare -rn node interruption-page.mjs - 22 node > "$folder/example.html"
~~~

Open the HTML offline. It has no scripts, remote assets, forms or wallet hooks. The first service can be `node` or `go`. Compare 22 and 23. These two attempts share the same call data, but their envelopes and reviews differ.

## Rebuild both measurements

Use the [original Issue 6 input and cached Go dependencies](README.md#reproduce-in-a-clean-checkout) and [pinned execution-specs environment](DIVERSITY.md). Set `WALLET` to the absolute path to the original public **synthetic** zip, `CAW_EELS_SOURCE` to the trusted source checkout containing `src/ethereum` and `CAW_EELS_PYTHON` to its locked interpreter. Run on a Linux host that permits network namespaces. Do not execute anything from an evidence zip. Do not use real wallet data.

~~~bash
work="$(mktemp -d)"
bash check-interruptions.sh "$work/readings"
cmp interruption-results.json "$work/readings/interrupted.json"
unshare -rn node interruption.mjs "$work/readings/process.log" 22 direct node
unshare -rn node interruption-page.mjs "$work/readings/process.log" 23 go > "$work/other.html"
# Optional, with Python Playwright and trusted browser binaries already installed
unshare -rn bash -ec 'ip link set lo up; exec python3 -B "$@"' demo interruption-browser.py "$work/readings/process.log"
~~~

The script checks the original archive digest, runs Go vet, requires four named passes, verifies the 56 prior wallet results byte for byte, compares the earlier 112 process rows and checks all 168 new rows. Missing results, unreviewed bytes, different recipients, payer, timing, charges, ordering or state invalidate the reading. The browser test opens only the page generated from the reviewed records. Report failures and skipped steps with your revision, operating system, runtime versions and shared tooling.

## Evidence on 26 December 2026 UTC

The process exercise ran twice, also using the packaged script. Geth 1.17.11, Go 1.27.5, Node 24.20.0 and the separate Python execution-specs implementation agreed on 24 settlements and 88 reverts across the 112 included rows. The 56 missing receipts remained unpriced. EELS reconstructed the four outcomes per archived envelope independently. It did not independently operate either relay. The set covers four ordinary accounts, one contract wallet case and nine delegated attempts. That is fourteen archived inputs, not fourteen wallet products.

There were 28 direct delivery rows, 28 replacement-first rows, 56 at or past expiry and 64 forced inclusions marked for review. These categories overlap. The [policy controls](POLICY-WINDOW.md) use invented wallet behavior. The Node suite passed **29/29** with zero skips, including 23 single changes to the report. Chromium 145 and Linux WebKit 26 ran the page at widths 390, 820 and 1440 and after resizing. Physical devices remain untested. The first assertion compared case-sensitive address strings. The updated test checks all 20 bytes in the same lowercase encoding as the result.

| Reproduced output | SHA-256 |
| --- | --- |
| Paired wallet outcomes | `78df4adc3d6d5ad053069b7a86dad5ca8b7f40466bf358197128b316494eab0f` |
| 168-case summary | `b6b581f93acdb8676da9e14b5a893a81363d5fee6768c797bfa703347419e845` |
| Full local report page for attempt 22 with Node first | `0046756d4b8943135c635ce9aad28619248d7443c4973de22c1251d959454a5b` |

**Remaining disagreement.** Strict execution still stops at 42 of 43 wallet receipts. The earlier authority transaction recorded 36,800 gas and the empty opening gives 46,000. The [missing parent state](METERING.md) remains unresolved. The two implementations share one operator, historical inputs and assumptions. Public delivery, fresh wallet compatibility, proof of inclusion, separate operation and release agreement remain open.
