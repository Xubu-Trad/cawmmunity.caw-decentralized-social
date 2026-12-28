# Does a different reader show the same person, post and payment?

**Optional software comparison · 28 December 2026 UTC.** The [rehearsal remains on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). No holder has to repeat the [37 checks](README.md). Leave the two rehearsal checkouts alone. No files or attendance are requested.

In the [published example](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d41d2e45282447b8243b7864f6cde68ff22af8af/release/sepolia/replay/block-range/logbook/photo-example.mjs), one person writes the first post, a second holds the name when that post earns a reCAW payment, and a third holds it at recovery. A single balance cannot tell you if the history shows the right three people.

This additional test reopens two fictional histories. They agree through block 15. The next transfer goes to a different address in each history. Both are internally consistent. Using one history’s final page with the other history must fail, even though **every amount agrees**.

## What was checked

* The existing JavaScript reader chooses the sample name locally, verifies both transfers and prepares the displayed values. [The exporter](perspective.mjs) supplies only invented in-memory records. It takes no filename, endpoint, key or name.
* The [Geth test](../../../geth/outside/evidence_lab_test.go) uses the earlier and two ending header hashes fixed in its source, the existing program checks, Geth’s receipt trie and account and storage proofs. It verifies 17 headers and 24 receipts including one failed transaction, an empty block, and 189 storage values over five stops per history. A verified zero is different from a missing proof.
* [The second ledger](../../../geth/outside/accounts_lab_test.go) derives both names’ balances, stake, earnings and the three publication records anew from the events. It checks them against the proved slots. Only then does it compare what the selected reader shows, including the text, photo references, original writers, holder at each payment and current owner.
* [Disagreement tests](../../../geth/outside/compare_lab_test.go) exercise a mixed ending, lost and changed receipts, incomplete state, a false credit, an original writer shown as the current holder, a delayed payment wrongly assigned to the last holder, and other mismatches. The two proof sets are never joined to repair a failed comparison.

### Expected figures for the name that changes hands

| Height | Holder at this stop | Credit including pending | Staked | Direct to date | Staking rewards to date | Of which pending | Written posts |
|---|---|---:|---:|---:|---:|---:|---:|
| 11 | First | 51,900 | 100 | 1,600 | 5,400 | 5,400 | 1 |
| 12 | Second | 51,900 | 100 | 1,600 | 5,400 | 5,400 | 1 |
| 15 | Second | 45,900 | 100 | 3,600 | 7,400 | 2,000 | 2 |
| 16 | Third | 45,900 | 100 | 3,600 | 7,400 | 2,000 | 2 |
| 17 | Third | 75,900 | 100 | 27,600 | 13,400 | 8,000 | 2 |

These are whole **invented test units**. From 12 to 15 the account gains 2,500 on deposit, spends 5,000 to publish, withdraws 7,500, then receives 2,000 directly and 2,000 in staking rewards. Pending rewards are already in credit. The holder changes in blocks 12 and 16 without a change to any of the five amounts. Nothing here selects a public fee or resolves the distribution rules.

## Reproduce only if useful

Use a disposable, reviewed checkout containing this comparison on Linux. Work as an ordinary user with Node 24, Go 1.27.5, the existing [locked Geth modules](../../../geth/go.mod) cached and verified, and a writable private temporary location where test binaries can run. No package installation, internet access, private data or background service is needed by the comparison. Do not lower system protections to run this test.

From the repository root in a **disconnected** environment with a clean path to those tools, run

~~~bash
bash release/sepolia/replay/block-range/logbook/return-lab/compare.sh
~~~

The script checks interfaces, refuses arguments, verifies the cached modules and compiles an opt-in test binary. It pipes the two generated examples directly into the checker. Its temporary binary is removed on exit. It does not run on the ordinary observer path or change the holder commands. Host isolation remains the responsibility of the person running it.

On one Linux environment with Node 24.20.0 and Geth 1.17.11, both positive histories and 17 rejection cases passed. A separate check refused six input problems covering empty, incomplete, reordered, duplicated, extra and oversized data. Preserve a first disagreement privately even if a retry succeeds. A short optional public report can give the revision and first differing test. Keep names, usernames, file paths, screenshots, logs, times and links to participants private.

**Limits.** One maintainer ran both implementations. They share the fictional records, trial assumptions and code for producing inputs. The Go comparison is only for these two fixed examples with two stakers, whole amounts and one eligible recipient per payout. It does not fetch photos, execute transaction bodies, establish a sender, authenticate a starting point, prove independent custody or witness a shutdown. It does not change the release decision.
