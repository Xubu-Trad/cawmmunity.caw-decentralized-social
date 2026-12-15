# Two gas measurements and four linked Sepolia blocks

15 December 2026 · **PASS_WITHIN_SCOPE** · [Complete result](result.json) · [Original receipt review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7724767184)

The original comparison could accept a one-unit error in the smaller of two reported gas charges. The header commits to the larger charge. A receipt commits to a different running quantity. Neither determines the smaller one. This experiment reads both charges from each execution and compares them transaction by transaction. It leaves the reviewed pilot unchanged.

## Observations

| Block | Receipts | Reverts | Logs | Execution | State | Final receipt cumulative | Block gas | Parent |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 12332195 | 105 | 4 | 285 | 17974497 | 44160390 | 60663023 | 44160390 | witness |
| 12333044 | 117 | 3 | 343 | 18720599 | 12368520 | 30341116 | 18720599 | witness |
| 12339356 | 109 | 9 | 475 | 21678732 | 91769400 | 110295741 | 91769400 | witness |
| 12339357 | 160 | 5 | 459 | 34155648 | 138174300 | 168113958 | 138174300 | carried |
| 12339358 | 375 | 12 | 434 | 30421112 | 94664160 | 122056436 | 94664160 | carried |
| 12339359 | 162 | 13 | 459 | 30238372 | 95335830 | 122392111 | 95335830 | carried |

Geth and EELS agreed on 1,028 ordered receipts, 982 successes, 46 reverts and 2,455 logs. Ethrex checked the payload again. Only the first two implementations generated the compared receipt transcripts. Six cases include the earlier three. The last four blocks form **three** consecutive transitions. No link is asserted across the two large gaps.

- [Inputs](inputs.mjs) anchor the last block to the exact #82 header, walk backwards through Keccak-checked RLP parents and select three preceding witnesses from the same archived batch. Every member has a fixed length and hash. Execution proceeds forwards.
- [Geth](driver.mjs) first uses the original reader. An additional temporary driver uses the standard `OnTxEndV2` callback. The transaction and receipt files from the two passes must be byte identical. A separate root calculation checks transaction, receipt, state, header and parent commitments.
- On the three linked edges [the observer](observer.go) opens state at the **previously computed root** and supplies the previous execution's measured block gas to the fee verifier. It requires equality with the producer parent, number and hash. It checks the next fee and blob context using Sepolia rules. The next witness supplies the paths missing from the partial trie. Matching commitments preserve opaque subtrees. The experiment checks stateless execution with linked roots. Stateful database sync remains untested.
- [The EELS reader](settlement.py) observes settlement within the pinned fork, then reruns the separate account reconstruction from the witness. [The comparison](compare.mjs) checks every row, running receipt prefix and final total. The gas row commitment covers ordered transaction hash, execution, state and receipt charge. Reordering charges between engines cannot be hidden by a matching block total. This is an implementation cross-check. Header data alone cannot certify a pair of fabricated reports.
- Both state readers independently compare account balance, nonce, code hash, storage root and the updated [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935) history slot before and after each block. Each post value equals the parent block hash. On a linked step the entire previous history account equals the new opening account. On block 12339359 both readers also find the published funding address absent before and holding 2.5 test ETH at nonce zero after. This does not imply any current balance or user access.

See the [state gas design](https://eips.ethereum.org/EIPS/eip-8037) and [base fee rule](https://eips.ethereum.org/EIPS/eip-1559). The executable checks use the exact historical client versions. Current canonical ancestry, independently chosen initial trust, independent archive operation, live CAW execution, availability of arbitrary historical witnesses, full-fork coverage and public sign-off remain unestablished.

## Controls

Each block first reproduces the older supplemental acceptance and then rejects the same smaller-dimension increment. This includes execution +1 at 12332195 and state +1 at 12333044. Six single-engine changes per block, same-total receipt prefix drift, a leading zero, missing, extra and reordered observations all fail the added comparison. On each carried transition it also rejects a substituted root, a gas increment, cumulative receipt gas used as fee input, stale prior height, no ancestor and missing state. A timeout or crashed process cannot count as a refusal. A failing run reports block and phase and writes no completed result.

## Reproduction

Start at the review branch based on #82 head `33f64c8aff428106cf64d8d8c50bf042dec5d27e`. Use [the #82 fixed inputs and history steps](../../pilot/RUN.md) to reconstruct the original historical outputs separately. Run its source inventory on a clean #82 checkout. This sibling experiment adds files. Do not regenerate those earlier pins here.

Use Node 24.20.0 with the locked local-console dependencies, Go 1.27.5 and the cached read-only Geth 1.17.11 module. Use an isolated Python 3.12 environment with EELS 21.0.7, the [reviewed native host](../diverse/README.md) and the archive tools in the [receipts runbook](../receipts/README.md). Set `CAW_ETHREX`, `CAW_ETHREX_SHA256`, `CAW_EELS_SOURCE`, `CAW_EELS_PYTHON` and `CAW_ONBOARD_INPUTS` separately. Keep absolute paths. Use the existing `batch` and `work` variables from the #82 historical run. The batch must be 87,024,052 bytes with SHA-256 `baf0897d43ba92229b25f265476e339d826bdbe39e8e06201534803c0458621d`.

~~~sh
set -eu
d=release/sepolia/replay/dimensions
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
node --test "$d/dimensions.test.mjs"
out=$(mktemp -d)
node "$d/run.mjs" "$CAW_ONBOARD_INPUTS/stateless" "$work/history-run/engines" "$batch" "$out/replay"
node "$d/reviewed.mjs" "$out/replay/result.json"
cmp "$out/replay/result.json" "$d/result.json"
sha256sum "$out/replay/result.json"
~~~

Expected SHA-256 `2a8dc458abe7da313e27be99b8c4ba189550a2e3a6e2c2333a4c381ffed67b56` for the recorded binary. Fast tests only exercise fixtures and summary consistency. Run the full command for a reproduction.

An independently built Ethrex executable may differ. Do not adopt an unknown checksum or overwrite the reference. Authenticate the build and record its expected digest through your own review first. Set `CAW_ETHREX_SHA256` and pass `--operator-reviewed-binary YOUR_APPROVED_SHA256` to both Node commands, after the positional arguments. Only that explicit digest can differ. The driver hashes the bytes before execution. The comparison prints both hashes and requires all remaining fields to match exactly. Preserve both files. This local choice establishes no independent reviewer identity.

Please report the revision, versions, input provenance, hashes, first differing block and phase, skipped steps and any independent selection or custody evidence. Do not include secrets. These results leave acceptance at **0/12 NOT_RUN**.
