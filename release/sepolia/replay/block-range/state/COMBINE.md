# Carry fewer repeated account proofs to a second reader

[ahdmesh measured an 802-byte difference](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7804893544) for four staked examples. A smaller first request can require an extra round to collect reward metadata. The archive may have to repeat the same account proof.

Use the [13-key opening](COMPACT.md) by default. After collection, `combine.mjs` checks every ordinary response against the held block and program binding, groups the proved slots by account and verifies the result again. A wrong duplicate fails before grouping. It keeps the 16-key and 64 KiB proof limits per record, even when that means repeating an account. It does not rely on the archive to perform the combination.

## Reproduce without an archive

From the repository root with Node 24, run

~~~sh
s=release/sepolia/replay/block-range/state
node --test "$s/combine.test.mjs"
node "$s/combine-check.mjs"
~~~

[Recalculated sizes for invented data](results/combined/invented.json) include record delimiters. Both approaches yielded the same four staked views and byte-identical packed replies for each corresponding view. The unstaked view needs no reward branch.

| Example | First request of 13 keys, bytes before → after | First request of 11 keys, bytes before → after |
| --- | ---: | ---: |
| No stake | 8,219 → 8,219 | 7,466 → 7,466 |
| Two staked views with 16 paths each | 19,106 → 18,304 | 19,908 → 18,304 |
| Two staked views with 17 paths each | 20,925 → 20,123 | 21,727 → 20,123 |

The 11-key start still took three rounds for each staked example against two with the default. This reduces offline handoff size in those examples. It does not save any upstream requests. Other encodings and other proof shapes can change the sizes. There is no fee or gas claim.

[Collect, pack and reopen locally](REFILL.md) to use the same checks with a replacement archive after an interruption.

## Local handoff

Use the [independent inputs and precautions](HOLDINGS.md) first. Retain original responses as evidence. These files reveal selected paths and could identify the account. Keep them private. Use fresh output names and check for successful exit before moving a file.

~~~sh
set -euC
umask 077
s=release/sepolia/replay/block-range/state
node "$s/combine.mjs" "$point" "$end" "$tip" "$binding" roles.json first.ndjson next.ndjson -- blocks.ndjson >packed.ndjson
node "$s/account.mjs" proofs "$point" "$end" "$tip" "$binding" roles.json packed.ndjson -- blocks.ndjson <choice >view.json
~~~

A partial set can be packed. It cannot authorize an incomplete balance. As [WD-27 observed](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7836291602), a whole missing role and a missing storage path both call for a repair request. The command now distinguishes them and identifies the matching planner. For ordinary proofs, run

~~~sh
node "$s/plan.mjs" repair "$point" "$end" "$tip" "$binding" roles.json packed.ndjson -- blocks.ndjson <choice >needed.ndjson
~~~

Obtain the missing evidence under the original pins, then verify again with all the parts. Invalid evidence must be rejected. A malformed or mismatched reply is not an instruction to trust new pins. The older local trial has a separate `trial-repair` mode for tagged zero leaves. This converter never accepts those records.

A completed holdings check still returns **INCOMPLETE_HISTORY**. There is no historical reconstruction, independently established starting point, live deployment or test of separate archive custody here.
