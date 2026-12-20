# When can an archive skip two storage keys?

[ahdmesh’s R-02 review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7798730431) reported a zero-stake view that the reader could verify from 11 positions. The first request asked for 13. Two of them, the tree depth and the account's reward index, only matter once the account has a positive stake.

**Pick a request strategy before collecting proofs.** The two strategies use the same verifier and the same four program roles. Each request carries the block hash. Both keep the choice of name local, but a provider can infer it from the requested storage paths. Even the number of rounds can reveal information. Keep the requests and responses private.

| Strategy | First request | If verified stake is zero | If verified stake is positive |
| --- | --- | --- | --- |
| `start` then `next` | 13 keys | Done in one round | Ask for the reward path in a second round |
| `compact` then `repair` | 11 keys | Done in one round | Ask for depth and index, then the reward path |

The first option stays the default. The second can save data when there is no active stake. For a staked name, it usually costs another round and a repeated account witness. This comparison establishes no universal minimum.

After collecting responses, [pack and recheck repeated account proofs](COMBINE.md) for another reader. This can reduce the size of the handoff without changing the request strategy.

If a whole opening response goes missing, use [the repair sequence](HOLDINGS.md#when-the-opening-pool-response-is-missing). `next` needs authenticated depth and index for a positive stake. The usual `repair` may take several rounds. `repair-start` can recover the missing opening metadata in the same exchange as the stake. Both use the same verifier.

## Using the smaller first request

Follow the [holdings instructions](HOLDINGS.md) to obtain the trusted end, program binding, role list and header responses. Work only on a local trial, using a private directory. These commands produce request files offline. An archive operator supplies the corresponding answers.

~~~sh
set -euC
umask 077
s=release/sepolia/replay/block-range/state
node "$s/plan.mjs" compact "$point" "$end" "$tip" "$binding" roles.json blocks.ndjson <choice >first-request.ndjson
# After the first response arrives
node "$s/plan.mjs" repair "$point" "$end" "$tip" "$binding" roles.json first-answer.ndjson -- blocks.ndjson <choice >missing.ndjson
~~~

When the output file is nonempty, obtain those responses at the same block. Repeat `repair` with all response files before `--` and a new output filename. It subtracts already verified slots at every stage. It will request a missing stake proof even when the answer would be zero. An invalid proof stops the planner.

Once there are no more requests, pass the same responses to `account.mjs proofs`. The following covers the one-round example. Include any further answers before `--` when needed.

~~~sh
node "$s/account.mjs" proofs "$point" "$end" "$tip" "$binding" roles.json first-answer.ndjson -- blocks.ndjson <choice >private-view.json
~~~

A planner's empty output cannot attest any balance. The verifier checks the amounts and returns `INCOMPLETE_HISTORY`. A complete historical read must still recover the posts. The separate `trial-repair` and `trial-paths` modes remain specific to the earlier local trial format. There is no fallback to them in ordinary proof mode.

## Reproduction · 17 December 2026 UTC

~~~sh
node --test "$s/compact.test.mjs"
node "$s/compact-check.mjs" example
~~~

The [example](results/compact/example.json) uses a new invented state with positive credit, direct income and rewards, but no stake. It has a separate root and no execution or receipt claim. We built this example ourselves. The four original views of the two names in the example history all have stake. We did not receive the reviewer's private inputs.

| Read | 13-key start | 11-key start |
| --- | ---: | ---: |
| Unstaked example | 8,219 bytes | 7,466 bytes |
| Four earlier local views at 97 with stake | 114,724 bytes | 122,080 bytes |
| Four later local views at 170 without stake | 89,870 bytes | 79,298 bytes |

The instrument counts serialized response records including the repeated account proofs, before any compression or transport. These are data sizes. No gas cost, network latency or fee was measured. Each omission of one of the eleven keys in the new example stopped the account read until the exact key returned. We checked the same view in a fresh reader process.

[Trial A](results/compact/first.json) and [trial B](results/compact/second.json) used retained local snapshots to emulate replies, including their explicitly tagged zero leaves. All eight account comparisons matched the prior execution controls. Both captures were held by the same operator. To repeat with private trial inputs, the two full frames serve the projector only. The prior comparison and execution inputs are test controls only.

~~~sh
node "$s/compact-check.mjs" trial "$tip" "$binding" "$FRAME97" "$FRAME170" "$BLOCKS" "$PRIOR_EXECUTION" "$CONTROL"
~~~

The reader receives only header responses and selected paths. No new transactions, signing, public deployment or independent custody result.
