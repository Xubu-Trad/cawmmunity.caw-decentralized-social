# Selective recovery of a funded name

If a holder has lost post bodies, the complete reader still fails. A reader who explicitly chooses the **holdings-only** operation can now ask an archive for the owner's current credit, stake, direct and staking earnings, pending rewards and ownership epoch. The reader also checks coverage by the pool and reads the configured test wallet. No publication, writer, transaction or transfer history is asserted. The only success status here is `INCOMPLETE_HISTORY`. Never substitute this result for a full recovery check.

A missing value stops the read. A verified exclusion path can prove zero. A second archive can answer just the missing keys. Both are checked against the same block, on a header chain ending at an externally held hash. Neither archive gets to select a replacement checkpoint or a different implementation.

[Choose between two strategies](COMPACT.md). The original first request asks for 13 positions. A compact first request asks for 11 and defers the two reward-tree inputs until a positive stake is proven. It needs an additional round for a staked name. Both check the same amounts. See [the reviewer's observation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7798730431).

[Compare recovery costs](WIRE.md) with the five public examples. Losing the pool can reverse the tradeoff between fewer initial keys and one fewer exchange. The comparison leaves both defaults unchanged.

For a matching local archive, the [resumable reader](REFILL.md) regenerates the requests, verifies replies before saving them and reopens from disk. Use the manual steps below to exchange files without connecting the reader to an endpoint.

## Run with the invented example

Use Node 24 from the repository root. No install, public RPC, live signing or wallet.

~~~sh
d=release/sepolia/replay/block-range
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$d"/logbook/*.test.mjs
node "$d"/state/account-check.mjs example
~~~

Compare the aggregate with [the invented run](results/holdings/invented.json). The CLI test starts a new receiver process at each step. Its two query responders come from a local projector over invented cells. Anyone can choose another test name or repeat a missing-path case. [Projector](project.mjs) is a test helper. Neither receiving entry point imports it.

## With an ordinary archive of a matching trial

1. Obtain the selected point, end height, 32-byte end hash and program binding independently. Verify the trial, the four runtime programs and the specific storage layout before using these decoders. The reader checks membership and identity relative to these anchors. It does not establish trust in those anchors.
2. Collect hash-only block headers from the target through the end, one JSON result per line. The trial uses its existing bounded Cancun header format. The end is at most 4,096 and the first height is at least 5. This is not a general-purpose Sepolia verifier.
3. Obtain a JSON array of four pairs, each `[address,codeHash]`, lower-case hexadecimal with a 0x prefix. Use token, registry, pool and configured test wallet order. Its compact JSON encoding inside `["caw/local-storage/1",pairs]` must match the independently held SHA-256 binding without a prefix. Use a private directory, never general application logs.
4. Put the selected lowercase name on standard input. The untrusted archive receives no literal name. Slot keys, request timing and patterns can still reveal it. Keep all intermediate data private, including request lists and results. Do not query an unrelated network.

~~~sh
umask 077
s=release/sepolia/replay/block-range/state
node "$s/plan.mjs" start "$point" "$end" "$tip" "$binding" roles.json blocks.ndjson <choice >round1.ndjson
~~~

Each line is a single unsigned [eth_getProof request](https://eips.ethereum.org/EIPS/eip-1186) with at most 16 storage keys and a [canonical block-hash selector](https://eips.ethereum.org/EIPS/eip-1898). Use an archive that supports both. Nothing in these commands connects to it. Supply the returned result objects or successful JSON-RPC envelopes, one per line. Always keep responses separate from requests. Do not fall back to `latest`.

~~~sh
node "$s/plan.mjs" next "$point" "$end" "$tip" "$binding" roles.json answers1.ndjson -- blocks.ndjson <choice >round2.ndjson
~~~

Only the authenticated stake, tree depth and index determine the next keys. If the proof shows zero stake there are no more queries. With two rounds, collect the second response file. Omit it below if there were no further queries.

~~~sh
node "$s/account.mjs" proofs "$point" "$end" "$tip" "$binding" roles.json answers1.ndjson answers2.ndjson -- blocks.ndjson <choice >view.json
~~~

When only part of a response set survives, supply the nonempty surviving files to `repair`. A failed proof is an error. It is not evidence for another block or for a zero. Remove an invalid file from the input set and obtain a fresh response from an alternative holder under the original pins. The planner requests missing basic positions first. It asks for missing depth and index only for proven positive stake. It then derives any reward paths. Repeat the command with the additional answer files. Empty output means that the planner has no further requests. Only `account.mjs` verifies the final amounts.

~~~sh
node "$s/plan.mjs" repair "$point" "$end" "$tip" "$binding" roles.json surviving.ndjson -- blocks.ndjson <choice >request-again.ndjson
# Example after one replacement. Add all later files to both commands if more rounds are needed.
node "$s/plan.mjs" repair "$point" "$end" "$tip" "$binding" roles.json surviving.ndjson replacement.ndjson -- blocks.ndjson <choice >remaining-after-repair.ndjson
# Proceed with this read only after the planner succeeds and requests nothing.
node "$s/account.mjs" proofs "$point" "$end" "$tip" "$binding" roles.json surviving.ndjson replacement.ndjson -- blocks.ndjson <choice >view.json
~~~

If a complete validated trial storage table survived instead, use `account.mjs tables` followed by the same four anchors and the state and header files. The standalone [storage reader](README.md) still requires committed publications.

### When the opening pool response is missing

[WD-27’s independent run](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7843616902) covered the loss of a whole response, even after packing. The `next` command expects a complete first round. After a loss, keep using the repair planner until it asks for nothing. If the process exits unsuccessfully, stop. Empty output counts only on success. Never replace a trusted block or program binding to make an answer fit.

| Choice after losing the pool response | First refill | After verifying positive stake | Before stake is known |
| --- | --- | --- | --- |
| `repair` | Six missing basic pool keys | Request depth and index, then the missing reward path | Wait for the proof before asking for metadata |
| `repair-start` | Restore up to eight missing pool keys from the original `start` | Request just the remaining reward path if the other roles were complete | May request two extra keys, as `start` does |

The second choice is optional and applies only to ordinary proof files. It restores the opening request pattern when the cost of another exchange matters. Once the evidence proves a zero stake, both choices skip the metadata. Neither requests a key already verified at the same block. Request counts and paths can reveal information. Exchange them privately.

~~~sh
# Same local settings, fixed point, role order, headers and private selection as above.
node "$s/plan.mjs" repair-start "$point" "$end" "$tip" "$binding" roles.json surviving.ndjson -- blocks.ndjson <choice >restore.ndjson
# Have a holder answer restore.ndjson at that block, then add the replies.
node "$s/plan.mjs" repair "$point" "$end" "$tip" "$binding" roles.json surviving.ndjson restored.ndjson -- blocks.ndjson <choice >remaining.ndjson
~~~

If the second output contains requests, collect their replies and repeat `repair` with **all** of the retained files. Use a new output file each time. Only a final successful `account.mjs proofs` read establishes holdings. Never use `trial-repair` to work around a rejected ordinary response. The local trial path has its own tagged record format.

The [regression](opening.test.mjs) uses public, invented inputs. It covers both names at points 11 and 12, an unstaked case, packed and unpacked answers, one complete role withheld, partial records, a stale anchor and damaged duplicate replies. Run `node --test --test-concurrency=1 release/sepolia/replay/block-range/state/opening.test.mjs` from the root. The final balances agree with the full response. All views remain `INCOMPLETE_HISTORY`. Externally held funded history still needs an independent operator.

## What was actually recovered

| Test | Points | Per-name proof requests before repair | Observed result |
| --- | --- | --- | --- |
| [Invented data](results/holdings/invented.json) | 11, 12 | 4 + 1 | Ordinary proof format for all selected values |
| [Local trial A](results/holdings/first.json) | 97, 170 | 4 + 1 at 97 and 4 at 170 | Prior execution and both local holdings readers agree |
| [Local trial B](results/holdings/second.json) | 97, 170 | 4 + 1 at 97 and 4 at 170 | Same comparison against a different pinned history |

In each case we withheld the registry response. A repair requested only its two keys. Each of eight local funded selections matched the complete storage reader and the prior execution comparison. The original transaction bodies, historical events, published posts and account export were absent from the sparse receiver. Complete state and the reference execution records were present **on the projector and comparison side**. Aggregate files carry no selected names, queries, balances or owner addresses.

The original local EVM tables retain some touched zero leaves. At 97 the direct projection needs two retained zeros across the two names. At 170 it needs seven. Ordinary proof ingestion rejects that representation. The separate `trial-next`, `trial-repair` and `trial-paths` modes can check the expressly tagged experimental record `["local-zero-v1",address,slot,proofNodes]` only if the exact proven storage leaf contains 0x80. A missing record, a different leaf or simple key absence cannot stand in for that tag. No changes to the ordinary Ethereum proof verifier.

Selective retrieval can improve availability at a cost in bytes. For these small local trials the two-name proof sets contain 26,819–38,111 bytes, compared with 9,412–9,882 for the complete storage records, excluding headers. Another operator may still serve ordinary per-key proofs even after a full export or post history has been lost.

All of our trial inputs and simulated replacements were held by one operator. A separate holder must still show independent acquisition and retention, authenticate both anchors and recover the requested values with the original builder offline. Report tool versions, scope, counts and first missing input on [the review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96). Keep unpublished account material private. No authority to transact, protocol acceptance or public deployment follows from this work.
