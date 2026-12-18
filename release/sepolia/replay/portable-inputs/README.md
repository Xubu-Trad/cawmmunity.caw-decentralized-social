# Recover two historical outcomes from public block data

A returning reader may know the sender and unsigned transaction digest after losing the transaction ID and contact with the submitter. Here the reader skips an absent first archive, checks two named Sepolia blocks and looks for both a successful transaction and a revert. No wallet, balance, hosted login, API key or resend is required. [Recorded comparison](result.json).

**Scope.** This is a historical rehearsal with public Ethereum examples chosen in advance. Neither example is a deployed CAW transaction. Both intents are known positive controls. The search is limited to these two non-adjacent blocks. The header RPC responses list all the transaction hashes as part of the block. No individual hash, receipt, status or index is a lookup input. We have no new evidence for custody by independent operators, initial weak-subjectivity trust, universal recovery or a public pilot. An incomplete search leaves inclusion unresolved.

| Sepolia block | Payload slot | What the two execution readers measured |
| --- | --- | --- |
| 12,332,195 | 11,789,247 | 101 successes and 4 reverts. 301 accounts and 832 words compared. 181 changed accounts and 405 changed words. Gas reported for block 44,160,390, receipts 60,663,023. |
| 12,333,044 | 11,790,143 | 114 successes and 3 reverts. 343 accounts and 1,159 words compared. 207 changed accounts and 499 changed words. Gas reported for block 18,720,599, receipts 30,341,116. |

1. [Authenticate the examples](ancestry.mjs). Recheck 338 committee rotations from the versioned Geth anchor at slot 9,032,384. The final signature at 11,801,537 has 499 participants. Match the execution commitment at slot 11,801,472. Follow the [history hashes](https://eips.ethereum.org/EIPS/eip-2935) at heights 12,343,878 → 12,335,687 → 12,331,887. Bind the older bootstrap at 11,788,928 to its [committed beacon root](https://eips.ethereum.org/EIPS/eip-4788). Recheck the last rotation and final signature in JavaScript. These are correlated checks. Their inputs share an anchor. The sample time is fixed for historical reproduction only.
2. Match each target hash and its second successor in this path. Verify both intervening parent links, timestamps, beacon root and bootstrap execution commitment. The three adjacent slots per target are an explicit condition of these examples. A missing slot cannot be bridged by guessing. The data supplied in [points](points) contains headers, branch evidence, three bootstraps and a finality update. It contains no original stateless file.
3. Read a [beacon payload envelope](https://ethereum.github.io/beacon-APIs/) and ordinary execution headers. Hash the [block access list](https://eips.ethereum.org/EIPS/eip-7928) before requesting the pre-state for its accounts and keys. Verify the [account and storage paths](https://eips.ethereum.org/EIPS/eip-1186) at the exact parent state root and check bytecode by hash. Do not rely on provider receipts, a supplied execution witness, the earlier SSZ archive or a post-state query. The files can contain unrelated provider metadata. Only the checked fields contribute to the outcome.
4. A storage deletion may leave a single surviving child in a trie branch. A proof for the deleted key alone can leave that child opaque. [Derive a bounded extra path](branches.mjs) and request another ordinary proof at the same parent. Verify the whole proof and require exactly the committed child. Earlier execution of 12,333,044 stopped at a missing trie node. Supplying four extra paths permitted execution. At 12,332,195, three supplemental directions were needed. A bounded search through indices 0–1,048,575 did not reach prefix `966b8`. Geth identified `1344938` as a public query index with that prefix. The reader now checks a fixed set of seven public query indices in constant work per direction. They do not identify stored data by themselves. Unknown directions stop the exercise. Removing the extra nodes must still reproduce a missing child. The selected proof keys do not reveal the unknown original storage preimage. Larger or unsupported cases stop.
5. [Reconstruct the binary input](serialize.mjs) for these two Amsterdam examples. Require empty execution request lists, one parent header, the [versioned hashes](https://eips.ethereum.org/EIPS/eip-4844) and their gas total, the pinned request root and exact decoding. The local input SHA-256 can differ from an earlier witness because proof material and ordering differ. Compare the block, state, transaction and receipt commitments.
6. [Find each intent once](search.mjs) over the whole search window. Geth generates receipts. Both ethers and Geth recover the sender and unsigned digest. Only a complete pair of blocks can settle the example. The unique outcomes in 12,333,044 are success at index 0 and revert at 76. Searching never resubmits a transaction. A stale or incomplete local record does not authorize any subsequent action.
7. [Compare account views](positions.mjs). Geth commits in memory and opens fresh before and after views. EELS evaluates its own views. Compare existence, balance, nonce, code hash, storage root and every listed word, including absent accounts and cleared storage. Reconcile starting values with parent proofs and final storage writes with the access list. Only touched keys are tested. Unexpanded subtrees remain opaque.
8. [Repeat the gas and receipt comparison](measure.mjs) using a separate checkout of [#85](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/b8de209b99eed81887318a874c4b4d8bddd83c2c/release/sepolia/replay/dimensions). Geth and EELS build ordered receipts and measure both gas dimensions. Ethrex checks payload execution only. Check the earlier **measurements** after recomputing the data. This is a regression comparison against known results. The [linked block exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/85) remains separate.

## Reproduce offline

Use reviewed sources on Linux with Node 24.20.0, the locked JavaScript dependencies, Go 1.27.5 and the Geth 1.17.11 module cache. Follow the [onboarding environment](../onboard/README.md), [Ethrex native host](../diverse/README.md) and [EELS Python 3.12 environment](../diverse/eels/README.md) for the tools only. Use the pinned EELS 21.0.7 source with assertions enabled. Prepare a separate, clean Git checkout of `b8de209b99eed81887318a874c4b4d8bddd83c2c` with its dependencies. Use the observer's [build verification procedure](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/b8de209b99eed81887318a874c4b4d8bddd83c2c/release/sepolia/replay/dimensions/README.md) for a separately reviewed native build. Set `CAW_EELS_PYTHON`, `CAW_EELS_SOURCE`, `CAW_ETHREX` and `CAW_ETHREX_SHA256` to reviewed values. Do not trust a binary merely because it ran.

From the root of this revision, use absolute paths. `periods` holds the original 35 committee inputs from the [preceding check](../checkpoint-cases/README.md). `observer` is the clean checkout described above. `archive` contains only the two public execution data folders described below. Use `files` for operator-supplied folders. `out` is a fresh private directory.

~~~sh
set -eu
umask 077
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
unset CAW_ONBOARD_INPUTS CAW_PERIODS CAW_ONBOARD_ARCHIVES CAW_EXTERNAL_ARCHIVES
p=release/sepolia/replay/portable-inputs
out=$(mktemp -d)
(cd "$p" && sha256sum -c input.sha256)
sums="$PWD/$p/../checkpoint-cases/periods.sha256"
(cd "$periods" && sha256sum -c "$sums")
node --test "$p/portable.test.mjs"
node "$p/ancestry.mjs" "$periods" "$p/points" > "$out/chain.json"
for n in 12332195 12333044; do
  node "$p/plan.mjs" "$n" "$archive/$n" > "$out/plan-$n.json"
done
# With the reference Ethrex binary
node "$p/reproduce.mjs" "$periods" "$observer" "$archive" files > "$out/observed.json"
~~~

**For a different, independently reviewed Ethrex build**, replace the final command with the following one. The reviewing operator supplies `APPROVED_SHA256` independently. It must equal the separately configured `CAW_ETHREX_SHA256`. Never set either value from an unreviewed local binary, a reply, the archive or a measurement report.

~~~sh
node "$p/reproduce.mjs" "$periods" "$observer" "$archive" files \
  --operator-reviewed-binary "$APPROVED_SHA256" > "$out/observed.json"
~~~

After [WD-27’s report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7827397501), the command validates the observer checkout, approval and executable **before** scanning history. A rejected approval and an unreadable or changed executable have separate errors. Execution still checks the pinned binary bytes again. A failed command leaves no valid report. Keep stderr and the exit code. Run `node "$p/check-review.mjs" "$observer"` to exercise the refusal cases with the pinned observer and reference binary. No replay or network is needed for that check.

On 18 December 2026 the offline check accepted the default and explicit reference selections and rejected 12 invalid cases. The 11 portable tests passed. Replaying both historical inputs from the restored directories with the reference build on Linux produced the [same report](result.json) byte for byte (SHA-256 `4e1fa4ee4363f83ed1aab1cb70b568e9b7dad6ac94c0ec0710b0bdb150d9930a`). The 222 receipts include seven reversions. These local checks reuse the original public inputs and shared dictionary. They establish neither a trusted starting point nor independent custody.

Keep both digests and any mismatches. Do not silently replace the reference. Compare every observation with [the example report](result.json). An alternate set of paths may produce a different input SHA-256. Compare the decoded data, local results and roots before attributing such a difference to serialization. The program checks an empty first source, both lookups, receipt counts, before and after account evidence and [negative cases](controls.mjs). A request for an absent or ambiguous intent must remain unresolved. An unreadable archive reports the first missing stage and height for that attempt, without recording home directories or the selected sender. Keep those diagnostics even if the next source works. Commands are read-only with respect to the chain.

### What was removed in the rehearsal

The file-mode run began from a newly extracted local copy. The two block directories contain 538 and 641 public response files. The committee inputs are a bootstrap and 34 update batches. The first archive is empty. The recovery routine reads no cached provider label and never calls a wallet, sponsor, explorer or historical RPC. Only the comparison after execution requires the separately pinned observer and its recorded outcomes. The historical consensus anchor is still an input. Local copies under a single operator provide no evidence about ongoing availability. No approval follows from the included selectors or their expected outcome.

## Supply the files yourself

Use a fresh folder for each operator. Repeatedly run `node "$p/plan.mjs" "$n" "$archive/$n"` with a selected example height. This command never contacts a provider. Exit 2 prints the next missing records. Exit 1 indicates invalid or unsupported records. Exit 0 means only that the input can be reconstructed. **Execute the full comparison separately.** Keep partial results. Do not edit a received proof to turn a failure into a pass.

- For each `name`, save the JSON-RPC **result value** as JSON, or the whole JSON response for the relative beacon GET. Use exactly one JSON value in each file. No HTTP headers or API keys. Supply the requested chain ID, exact block and envelope first, then parent and proof paths, then unique code and any required deletion paths.
- The operator can serve the whole exercise without knowing the intent selectors. The two block numbers and access lists are public. The requested records disclose which blocks a reader is checking. Network operators can see IP addresses, timing and requested proof paths. The offline client has no arbitrary URL input. Keep private wallet information out of the exercise.
- For a separate lookup, give `search.mjs` a JSON array like [intent.json](intent.json) on standard input. Supply up to three distinct archive directories after `--files`. Do not place real requests in a public report. A signing digest can identify a transaction and the returned result reveals its hash. One missing or ambiguous match stops resolution.

~~~sh
node "$p/search.mjs" "$periods" "$p/points" --files "$out/absent" "$archive" < "$p/intent.json"
~~~

### Optional public data comparison

The two payloads were read from ChainSafe's public Lodestar Sepolia service. The first pre-state came from ethPandaOps and the second from Thirdweb. The historical checkpoint walk used Tenderly and Thirdweb. Tenderly did not return the second requested history proof (RPC `-32099`). The proof read from Thirdweb was checked against the committed parent. Earlier pre-state requests hit HTTP 429. Preserve limits, errors and separately sourced files. If requesting the **same** historical examples, first confirm the services permit these reads and allow for hundreds of calls. Stop when an endpoint declines. Each new input is saved once and local files are rechecked on resume. Use a separate new folder if sources change.

~~~sh
mkdir -m 700 "$out/examples"
node "$p/prestate.mjs" --online 12332195 panda "$out/examples/12332195-panda"
node "$p/prestate.mjs" --online 12333044 thirdweb "$out/examples/12333044-thirdweb"
# With the reference binary
node "$p/reproduce.mjs" "$periods" "$observer" "$out/examples" examples > "$out/observed-examples.json"
# Alternative for the independently reviewed build only
# node "$p/reproduce.mjs" "$periods" "$observer" "$out/examples" examples --operator-reviewed-binary "$APPROVED_SHA256" > "$out/observed-examples.json"
~~~

These examples retain source labels in `origin.json`. In `files` mode those labels are neither required nor credited. A source label does not establish independence. This exercise reuses pinned control heights, committee evidence and comparison values. For an independent result, document how trust was established, select a recent checkpoint separately, obtain independent historical responses and preserve the first unavailable input. Record what survived the loss of a browser, original relay, service or machine, and which alternative operator held each piece of data. No deployment, signing, payment, new grant or public acceptance is involved.
