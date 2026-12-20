# How much does each recovery route transfer?

Run this check with Node 24 in a clean copy of the repository. It uses the five invented examples already in the tree. It accepts no selector, network address or private file.

~~~sh
d=release/sepolia/replay/block-range
node "$d/state/wire-check.mjs"
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$d"/logbook/*.test.mjs
~~~

Compare the first output with the [reference result](results/holdings/wire.json). The regression test checks the entire report. [ahdmesh's R-04 review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7877886179) prompted this check. The review included a separate accounting model and a different comparison matrix. This repository run shares the existing readers and counts independently serialized requests and replies.

## What changed the cost

Leave the 13-position opening and ordinary repair as the defaults. Someone who already has evidence can choose [repair-start](HOLDINGS.md) if retrieving the two reward inputs early is worth a possible larger reply. The recipient verifies the canonical block and all retained evidence first. Neither the archive nor an estimate of stake chooses the final balance.

For a fresh request the alternative is `compact`. For retained evidence the alternative is `repair-start`. The table shows the alternative **minus** the default. A negative number is a saving. Each positive-stake row holds for all four positive examples. There is one zero-stake example.

| Evidence already held | Stake | Rounds | Request bytes | Reply bytes | Total exchanged | Packed bytes |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| None | Positive | +1 | +214 | +802 | +1,016 | 0 |
| None | Zero | 0 | −138 | −753 | −891 | −753 |
| Opening without the pool | Positive | −1 | −214 | −802 | −1,016 | 0 |
| Opening without the pool | Zero | 0 | +138 | +753 | +891 | +753 |
| All other roles and only the pool stake | Positive | 0 | 0 | 0 | 0 | 0 |
| All other roles and only the pool stake | Zero | 0 | 0 | 0 | 0 | 0 |
| Either both reward inputs missing, first base key missing, or full opening held | Either | 0 | 0 | 0 | 0 | 0 |

A complete opening still requires a reward path for a staked name. With zero stake the same opening requires zero further bytes. A missing pool can reverse the choice that saved bytes on a fresh request. After packing, 28 of 30 comparisons gave identical files. The other two retained a different number of proven keys for the unbonded name. Both returned the same verified holdings. A recipient should compare what the proofs establish before treating a difference in archive length as a disagreement.

## What the check measures

- A round is one batch of independent requests. The next batch depends on verified replies. Retained bytes are excluded from new transfers.
- Each request and reply is UTF-8 JSON on a line, counting the final line feed. The check counts real serialized example data before compression. Transport headers, provider costs, bandwidth, latency and repeat distribution are unmeasured.
- Six starting conditions × five examples × two strategies × packing after each step or only at the end give 120 runs. Every run enforces the same block, no repeat keys, the same expected account, pool and wallet fields, verification of the packed file, and stable repacking. The reader refused all 188 early reads. In eight runs where positive stake was already known, combining the remaining opening fields removed one intermediate read per run. The ordinary repair in those cases now requires two rounds and 1,016 fewer bytes. See the [two partial-answer cases](../logbook/CONTINUATION.md). A zero-length request never substitutes for the verified final read.
- The result remains `INCOMPLETE_HISTORY`, with zero publications checked. There is no independently held matching archive or independently authenticated start in this exercise. It makes no claim about live availability or physical network performance.
